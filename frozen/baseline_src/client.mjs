// CT-001: no credential/header is ever stored in request records.
import { setTimeout as delay } from 'node:timers/promises';
export const MODEL = 'deepseek/deepseek-v4.1-flash-1017';
export const PRICE_CEILING = Object.freeze({prompt:0.25,completion:1.5});
export class OpenRouterClient {
  constructor({model=MODEL,budgetUsd,key=process.env.OPENROUTER_API_KEY,fetchImpl=fetch,maxAttempts=2,provider=null}={}) {
    if (!key) throw new Error('OPENROUTER_API_KEY missing');
    if (!(budgetUsd>0 && Number.isFinite(budgetUsd))) throw new Error('Use a finite positive budget');
    if (!Number.isInteger(maxAttempts)||maxAttempts<1||maxAttempts>3) throw new Error('Use 1-3 attempts');
    if(provider!==null&&!(typeof provider==='string'&&/^[a-z0-9][a-z0-9_./-]*$/.test(provider))) throw new Error('Invalid provider slug');
    this.provider=provider;
    this.model=model;this.budgetUsd=budgetUsd;this.key=key;this.fetchImpl=fetchImpl;
    this.maxAttempts=maxAttempts;this.records=[];this.spentUsd=0;
  }
  async complete({component,messages,maxTokens,options}) {
    if (!['actor','summarizer'].includes(component)) throw new Error('Unknown component');
    if (!Number.isInteger(maxTokens)||maxTokens<1) throw new Error('Invalid output cap');
    const settings=this.model==='openai/gpt-5-nano'?{reasoning:{effort:'minimal'}}:{temperature:0,reasoning:{effort:'none'}};
    const body={model:this.model,messages,...settings,max_tokens:maxTokens,usage:{include:true},provider:{require_parameters:true,max_price:PRICE_CEILING}};
    if(Array.isArray(options)&&component==='actor') body.response_format={type:'json_schema',json_schema:{name:'browser_action',strict:true,schema:{type:'object',properties:{pick:{type:'integer',minimum:1,maximum:options.length}},required:['pick'],additionalProperties:false}}};
    else if(options) for(const field of ['temperature','reasoning','provider','response_format']) if(Object.hasOwn(options,field)) body[field]=options[field];
    if(this.provider) body.provider={...body.provider,only:[this.provider],allow_fallbacks:false,require_parameters:true,max_price:PRICE_CEILING};
    const serialized=JSON.stringify(body);
    const snapshot=JSON.parse(serialized);
    const estimate=((Buffer.byteLength(serialized)+512)*PRICE_CEILING.prompt+maxTokens*PRICE_CEILING.completion)/1_000_000;
    for(let attempt=1;attempt<=this.maxAttempts;attempt++) {
      if(this.spentUsd+estimate>this.budgetUsd) throw new Error('Budget limit reached');
      this.spentUsd+=estimate;
      const started=performance.now();
      const record={component,attempt,model:this.model,request:structuredClone(snapshot),estimateUsd:estimate,httpStatus:null,responseModel:null,provider:null,usage:null,finishReason:null,durationMs:null,costUsd:estimate,costSource:'unknown-reserved',error:null};
      this.records.push(record);
      let response, result;
      try {
        response=await this.fetchImpl('https://openrouter.ai/api/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+this.key,'Content-Type':'application/json'},body:serialized,signal:AbortSignal.timeout(35000)});
        record.httpStatus=response.status;
        result=await response.json();
      } catch {
        record.durationMs=performance.now()-started;record.error='request failed or invalid response JSON';
        if(attempt===this.maxAttempts) throw new Error('OpenRouter request failed; charge unknown (reserved estimate)');
        await delay(250*attempt);continue;
      }
      record.durationMs=performance.now()-started;
      record.responseModel=result.model??null;record.provider=result.provider??null;
      const usage=result.usage??{};
      record.usage={prompt_tokens:usage.prompt_tokens??null,completion_tokens:usage.completion_tokens??null,total_tokens:usage.total_tokens??null,reasoning_tokens:usage.completion_tokens_details?.reasoning_tokens??null,cost:usage.cost??null};
      record.finishReason=result.choices?.[0]?.finish_reason??null;
      if(typeof usage.cost==='number'&&Number.isFinite(usage.cost)&&usage.cost>=0){this.spentUsd+=usage.cost-estimate;record.costUsd=usage.cost;record.costSource='usage.cost';}
      if(!response.ok||result.error){
        record.error='OpenRouter HTTP '+response.status+(result.error?' response error':'');
        if(attempt<this.maxAttempts&&(response.status===429||response.status>=500)){await delay(250*attempt);continue;}
        throw new Error(record.error);
      }
      const text=result.choices?.[0]?.message?.content;
      return {text:typeof text==='string'?text:'',model:record.responseModel,provider:record.provider,usage:record.usage,finishReason:record.finishReason,durationMs:record.durationMs};
    }
  }
  summary(){
    return {requests:this.records.length,responses:this.records.filter(r=>r.httpStatus!==null).length,accountedSpendUsd:this.spentUsd,reportedCostUsd:this.records.filter(r=>r.costSource==='usage.cost').reduce((a,r)=>a+r.costUsd,0),unknownCostAttempts:this.records.filter(r=>r.costSource!=='usage.cost').length,incompleteTokenUsageAttempts:this.records.filter(r=>r.usage?.prompt_tokens==null||r.usage?.completion_tokens==null).length,inputTokens:this.records.reduce((a,r)=>a+(r.usage?.prompt_tokens??0),0),outputTokens:this.records.reduce((a,r)=>a+(r.usage?.completion_tokens??0),0)};
  }
}
