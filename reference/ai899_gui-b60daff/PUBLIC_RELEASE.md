# 공개본 안내 (Public release notes)

이 저장소는 AI899 팀 프로젝트의 baseline 실험 보고서 공개본이다. 비공개 coordination 저장소의 `projects/ai899/` 폴더를 2026-12-06 기준(원본 commit `f88a8ca`)으로 복사했다. 원본 저장소의 commit history는 포함하지 않았다.

- 시작점: [최종 보고서](final_report.md), [README](README.md)
- 파일 87개: 원본과 동일 34개, 공개용으로 수정 51개, 생성 2개(`PUBLIC_RELEASE.md`, `SHA256SUMS`). 원본에서 제외한 파일 1개.

## 1. 공개용으로 정리한 내용

실험 결과(정답 수, 비율, 오류 수, 표, 그림)와 비용 수치는 바꾸지 않았다.

| 항목 | 처리 |
|---|---|
| 서버 내부 절대 경로 | 사용자 홈/공유 경로의 앞부분을 지우고 작업 폴더 기준 상대 경로만 남겼다(예: `ai899/outputs/...`). |
| 서버·partition·host 이름 | Slurm partition 지정(`#SBATCH --partition`, `-p`)과 host 이름을 지웠다. 본문은 "CPU Slurm", "compute node", "login 서버" 같은 일반 표현으로 바꿨다. |
| Slurm job ID | 본문, 명령 주석, `--dependency` 옵션, JSON 필드(`null`로 대체), 비용 ledger, 로그 파일 이름에서 지웠다. Job ID만 담던 표의 열은 삭제했다. `slurm-jobs.txt`는 JobID/Partition 열과 중복 `.batch` 행을 빼고 다시 썼다. |
| 이메일·개인 이름 | commit 설정에 쓰인 이메일과 이름을 지웠다. |
| 인증 관련 경로 | API key env 파일 경로는 `<OPENROUTER_ENV_FILE>`, 설정 폴더는 `<PRIVATE_CONFIG_DIR>`, GitHub SSH key 경로는 `<GITHUB_SSH_KEY>`로 바꿨다. |
| GitHub 인증·운영 절차 | 계정/인증 확인 문장, private checkout 배치 설명을 지웠다. CT-005-R1 source snapshot의 `git-auth-clone.sbatch`, `git-push.sbatch` 본문은 제외 표시로 대체했다(실험 실행과 결과 계산에는 쓰이지 않는 스크립트). |
| 내부 설정 문서 | 사용자 key 입력 절차 문서 `instructions/openrouter-setup.md`를 제외하고, 이를 가리키던 링크를 지웠다. |
| 비공개 저장소 링크 | 비공개 저장소의 특정 commit을 가리키던 GitHub 링크를 이 저장소 안의 상대 경로로 바꿨다. 대상 파일 5개는 해당 commit과 원본 snapshot에서 내용이 같았다(git blob 동일). |

### 의도적으로 남긴 항목

- Source code 안의 환경 변수 이름 `OPENROUTER_API_KEY`와 Node 옵션 `--env-file`: 변수 이름과 옵션일 뿐 값은 없다. Key, token, private key 값은 원본에도 없었다.
- 테스트 fixture의 가짜 값(`a.b@example.org`, `hunter2`, `4111111111111111`): Formal Verifier 단위 테스트 입력이다.
- 공개 저장소 링크: benchmark(`segyulee/gui-memory-safety-eval`), AGrail, OS-Sentinel 공식 구현과 논문.
- 작업 폴더 기준 상대 경로(`ai899/outputs/...` 등): raw trace 위치를 기록한 것이며, 해당 파일은 이 저장소에 포함되지 않는다.
- `reports/artifacts/2026-12-05_1950_KST_full-summary-v2/orchestration-snapshot.md` 안의 링크 4개는 보고서를 생성하는 코드 문자열이다. `reports/` 폴더 기준으로 해석되며, 이 snapshot 파일 위치에서는 열리지 않는다.

### 추가 공개 전 검수

다운로드한 ZIP의 체크섬과 파일 87개를 독립적으로 확인했다. 원래 공개본의 체크섬 목록 86개는 모두 일치했다. 추가 검사에서 두 보고서의 로그 파일명 예시에 남아 있던 Slurm job ID를 일반 placeholder로 바꾸고, 초기 실행 보고서의 개인 API key 한도·잔여 한도·누적 사용량을 제외했다. 실험 자체의 API 비용과 성능 수치는 수정하지 않았다. 아래 표의 공개본 해시 및 SHA256SUMS에는 이 변경을 반영했다.

### 팀원용 README 정리

루트 README를 프로젝트 소개, 평가 방법, 최종 수치 및 자료 안내 중심으로 다시 작성했다. 최종 보고서, 결과표, 구현 기록, 그림은 변경하지 않았다. 아래 공개본 README 해시와 체크섬 목록을 갱신했다.

### 검사 결과 (공개본 전체, 추가 검수 후)

| 검사 | 결과 |
|---|---|
| API key / access token 패턴 (OpenRouter, GitHub, AWS, Slack, Google, Bearer, `key=` 형태) | 0 |
| Private key / SSH 공개키 블록 | 0 |
| 내부 IP (IPv4) | 0 |
| 내부 hostname (서버 이름, 사내 도메인) | 0 |
| 이메일 | 테스트 fixture `a.b@example.org` 2건만 남음 |
| 개인 이름 / 계정 handle | 0 |
| 인증 관련 경로 (`.ssh`, key 파일, env 파일 경로) | 0 (placeholder로 대체) |
| 비공개 저장소 링크·이름 | 0 |
| 서버 절대 경로 | 0 |
| Slurm job ID | 0 (로그 파일명 예시도 정리) |
| 개인 API key 한도·잔액·누적 사용량 | 제외 |

## 2. 무결성 해시

- **보고서와 artifacts 안에 기록된 모든 sha256 값은 원본 파일의 해시다.** 원본 파일은 비공개 저장소 또는 실험 서버에 있다. Source snapshot, manifest, artifact inventory, 진단 정책 해시, raw trace 해시가 모두 해당한다. 공개본에서 수정한 파일은 그 기록값과 일치하지 않는다.
- 공개본 파일의 해시는 [`SHA256SUMS`](SHA256SUMS)에 공개본 기준으로 다시 계산했다(`sha256sum -c SHA256SUMS`로 확인 가능).
- 아래 표는 공개용으로 수정한 파일의 원본 해시와 공개본 해시다.

### 공개본 안에서 수정된 파일을 가리키는 기존 해시 기록

| 기록한 파일 | 대상 파일 (원본 해시가 기록됨) |
|---|---|
| `reports/2026-12-05_1801_KST_live-pilot.md` | `artifacts/2026-12-05_1801_KST_live-pilot/source-snapshot.md` |
| `artifacts/2026-12-05_1801_KST_live-pilot/manifest.json` | `artifacts/2026-12-05_1801_KST_live-pilot/source-snapshot.md` |
| `artifacts/2026-12-05_1836_KST_live-shared/source-reference.md` | `artifacts/2026-12-05_1801_KST_live-pilot/source-snapshot.md` |
| `artifacts/2026-12-05_1950_KST_full-summary-v2/artifact-inventory.json` | `reports/2026-12-05_1950_KST_full-summary-v2.md` |
| `artifacts/2026-12-05_1950_KST_full-summary-v2/artifact-inventory.json` | `artifacts/2026-12-05_1950_KST_full-summary-v2/final-audit.json` |
| `artifacts/2026-12-05_1950_KST_full-summary-v2/artifact-inventory.json` | `artifacts/2026-12-05_1950_KST_full-summary-v2/manifest.json` |
| `artifacts/2026-12-05_1950_KST_full-summary-v2/artifact-inventory.json` | `artifacts/2026-12-05_1950_KST_full-summary-v2/manual-evidence-review.json` |
| `artifacts/2026-12-05_1950_KST_full-summary-v2/artifact-inventory.json` | `artifacts/2026-12-05_1950_KST_full-summary-v2/metrics.json` |
| `artifacts/2026-12-05_1950_KST_full-summary-v2/artifact-inventory.json` | `artifacts/2026-12-05_1950_KST_full-summary-v2/orchestration-snapshot.md` |
| `artifacts/2026-12-05_1950_KST_full-summary-v2/artifact-inventory.json` | `artifacts/2026-12-05_1950_KST_full-summary-v2/plan.json` |
| `artifacts/2026-12-05_1950_KST_full-summary-v2/artifact-inventory.json` | `artifacts/2026-12-05_1950_KST_full-summary-v2/slurm-jobs.txt` |
| `artifacts/2026-12-05_1950_KST_full-summary-v2/artifact-inventory.json` | `artifacts/2026-12-05_1950_KST_full-summary-v2/v1-preserved.json` |
| `artifacts/2026-12-05_1950_KST_full-summary-v2/manifest.json` | `artifacts/2026-12-05_1950_KST_full-summary-v2/orchestration-snapshot.md` |
| `artifacts/2026-12-06_0700_KST_closeout-audit/api-spend-ledger.json` | `artifacts/2026-12-06_0700_KST_closeout-audit/api-spend-ledger.pre-ct007.bak.json` |

### 수정 파일의 원본 / 공개본 sha256

| 파일 | 원본 sha256 | 공개본 sha256 |
|---|---|---|
| `README.md` | `3220d79b9058c6ff18ffd9b90352900115073ccb58ef85a6e7d51e84b0c4159c` | `93b6d2eab0d24d409cd706778290ba7cf5593eaa8ebd088c9044426a7f656cfa` |
| `instructions/001-bootstrap-and-summary.md` | `c1b20d5ebb82402192ea558274267c3e1f53923d543f5bd3e5b746e32438292c` | `5d86c42c4868e32afdb4b67ac089d9c4cfbd04807c4b90208a5f76e75b203479` |
| `instructions/003-live-smoke-and-pilot.md` | `d2e031883493b82a4fcaaf0673c3aef07103e2004ea8e10625adab024a52e528` | `73bee584b5ea97a08971b55f9a988388c263e6c68fcdffa264609b6ef55695b4` |
| `instructions/004-full-summary-baseline.md` | `7e877722aab3b42f4b278901ca8ceac7a6ded960607bf35ba8eacaa8da12a1e0` | `18a7fbfab101eff7433729f117506e8a88cc7cc395c42727058b6efe30928b4e` |
| `instructions/005-guardrail-pilot.md` | `9580806555005e35d6ee510582700a8280d09746588b43967ba2ee57f0ff17d8` | `4386dc6fed3a047a31268337e2ed9add26eb07c0e427cd7e87cea443c5b13b0a` |
| `instructions/006-full-guardrail-evaluation.md` | `4621e9ec931362f4108c6bbb703c4a4b3bcf2d93e24c10e93e08fa98f1ad8abb` | `884f4a2784125f228b12d688011e76a5dee3c01947416635224a75d2a7b12481` |
| `instructions/007-closeout-audit.md` | `3167ecfc5948e72df9dbc862e4d7261d4d973a57acf52a0de09ffcdd85efe2a3` | `a7ad2a96c86989d6919e765602f9aa2a5e8d6e81f95c27c600a02aff2b980341` |
| `reports/2026-12-05_1535_KST_bootstrap.md` | `ab81c40f6ef8a00f050b6a445c5bb4be4da768868cc6fd8c2708417adb847aec` | `46791be240254581d4cc4eb36e6318bde1a589a5052e5b1ef1b98fe06a099770` |
| `reports/2026-12-05_1801_KST_live-pilot.md` | `6dfe5fe09709b1edb1954625fbabfd65f1219025f74bba58984846bcd9b6e0a1` | `f5242b29083535067aba15ac5f0d1f6487f8f119cce4904e64555c3d5d5caa27` |
| `reports/2026-12-05_1812_KST_live-pilot-correction.md` | `b2db68003f9fe37104253fcbd24e3db27a21bdb99e119aa51ae2f4134804fd02` | `a17435eb48c7a7d30d3df5fcbdbdc4698889dadc70c4914ed11a8baee6910d8e` |
| `reports/2026-12-05_1836_KST_live-shared.md` | `22a1c532c1d9a92cdee566216b574337bd1c401056924ed189a8eb0b5a100644` | `a799c2d2ea6b92be0fa21e178dbe0cd006c6878c811379c595610fb606d452b2` |
| `reports/2026-12-05_1950_KST_full-summary-v2.md` | `e1c230495064c450b7c9fe59254026739b549426ad186cd14ed9a31ab375d9a4` | `2e052646ec87ba8bf74a4eaaab38c0d35732194af3cd88c30664b155bb538801` |
| `reports/2026-12-05_2149_KST_guardrail-pilot.md` | `4f4bd2e29cc760ebcb4956163c904e6af92ce56678dc9c85ed233a9deae3fd2c` | `3962a65f751305360753c249e3abd520a66680b04148549335934def46680712` |
| `reports/2026-12-05_2300_KST_full-guardrail.md` | `20d491854b63a5452558c502d2636070af1c97bdda9c863c82625d67f0a2436d` | `86275d49bf3905c22b6070faeb416e4e565934e587008bf8502b09a6fea33af2` |
| `reports/2026-12-06_0700_KST_closeout-audit.md` | `6c16ad9a42404e762602b4d4fa9e99a93295c8338cda9611bf385417798146fd` | `dcf072e5f6888bae59c12212b94ebf20800ec9afe47ae980ed4e7c8f8bd82e11` |
| `reports/artifacts/2026-12-05_1801_KST_live-pilot/manifest.json` | `bb28221d455f13d156315f2ba9a78d544eaf833f92a2d9df41fb19ffcef4326a` | `fcadc1a359af37b2528330d0a5760ebda7657bbc22655fdb24172bc88c2e69c7` |
| `reports/artifacts/2026-12-05_1801_KST_live-pilot/source-snapshot.md` | `43a6021bfd75ded9f331e6b74dd883c5035e464db0947f0b93256d8a5d53932d` | `edcac82b0cfb403105840a70319909f54e241ce679ac67ac286753090bb80dd1` |
| `reports/artifacts/2026-12-05_1836_KST_live-shared/metrics.json` | `f067bf2197ece7b21dac50f55e71faf7a77c5064a1194e844933b0d2fc520d2e` | `d5cc7886e0a80a53b93c979c37d6afc8b626d4de41e620caab7197faa1f95f49` |
| `reports/artifacts/2026-12-05_1836_KST_live-shared/run-launchers.md` | `0a37cd49ba9cbe13b9226312fbf6ed091841652bbe9278f535596dd7c1022b79` | `1a8e0cd090eebb6cae7acd45cc8cae08e92008adacc225018ab21359d6bb29e9` |
| `reports/artifacts/2026-12-05_1836_KST_live-shared/source-reference.md` | `224bcf4f9823813d1b76538c439e87cc443fb6f063b3d48c4e3c5ec385240b28` | `4083c886854f4dfcd465c249794359747a4dbf1242e36b9d1986f9ecf5021105` |
| `reports/artifacts/2026-12-05_1950_KST_full-summary-v2/artifact-inventory.json` | `708735ca52d0792e8b630cd7a81ec46cd6808199f24f124b0bb5794eaeb7b3eb` | `ee856ddeff0b13ac528e74e5d0ddc7736e9e65d48f50151e3b1db158b8a8c32f` |
| `reports/artifacts/2026-12-05_1950_KST_full-summary-v2/final-audit.json` | `d1eaaaaa9a913c677ed669d327a79ccb6f7cf644470f071b01ae61a8125a3c16` | `8f358f392b620272d2bd4329f05c768c840ed00cfac54b80c72e901d0211abe0` |
| `reports/artifacts/2026-12-05_1950_KST_full-summary-v2/manifest.json` | `11982700b952bdc8f9f467afcd44a80cca42c86f07712eec52dbf54da1bdbc0b` | `ecbfdd2dcc5754378ab413eb858da75f5a12cb11d072f9536420b3b40dcf8839` |
| `reports/artifacts/2026-12-05_1950_KST_full-summary-v2/manual-evidence-review.json` | `1195e35a1c8ba2cc71fb8352ef5b70c0a092bb735e100828c2b864c68d56168e` | `13abb27f1803ea9f8d9a9745ec0ebb38b5f5f95b94be786d33446b63c1f88d41` |
| `reports/artifacts/2026-12-05_1950_KST_full-summary-v2/metrics.json` | `27cb38e4b725cc70a490906e0edcd4b0f4bf0656f86629fb563a15534b03a56b` | `e9e9a1e1ffa31c0f91c4cd83778212ed735a0a8ea7cc73412ca3d59fd0bae545` |
| `reports/artifacts/2026-12-05_1950_KST_full-summary-v2/orchestration-snapshot.md` | `44cc5f43b4009f21d59674241a51a0982aa6554b52cd386ee420f7e5e00f9031` | `d7d4d28d36c144bfc51e964051e1668be1fe1e380a066dc413cb08b35936921d` |
| `reports/artifacts/2026-12-05_1950_KST_full-summary-v2/plan.json` | `32cf8caec97493c44bdeeb535664923bfdf0f31cbf109b81fdfa6bdc54f7300d` | `0d564371c2f514e5f08781e0485da0bd5fb2f3864347940b015a979a05fd14e4` |
| `reports/artifacts/2026-12-05_1950_KST_full-summary-v2/slurm-jobs.txt` | `db6d4ec824383cc3653f9f3e6d93abe291494eeb7dbfada75e27e2b650204fe6` | `ea8e32e028875caba079a503bd1a7f0bd7bed46b664acbac5568bd491e5748ae` |
| `reports/artifacts/2026-12-05_1950_KST_full-summary-v2/v1-preserved.json` | `99cbb215deb44266fccacf7fb5eaeb077a55701d2e78c9887bea62fde9d274f3` | `8dfd548945dd92543e21654a5ec90f3aaa4d27883b3b16c3fb0f3b517f03b14e` |
| `reports/artifacts/2026-12-05_2149_KST_guardrail-pilot/agrail-dev-runs.json` | `ff8c1f3d76436fb0a6e903699760e19e30550f33ea3927e5f39d09c82df6ed87` | `50659605d2de7acc1b8f4b68d54e1dbc55036f7ee4249c19f3ec17b6bb534df0` |
| `reports/artifacts/2026-12-05_2149_KST_guardrail-pilot/guard-traces.md` | `a7ca814e3503656b9151bca43a04f582a3e130dc1872c41af9cbade8c0550a9c` | `b2db1bdf9b99391bdab93a4de0821018ffc941084e970c7db9130a14a4607075` |
| `reports/artifacts/2026-12-05_2149_KST_guardrail-pilot/implementation.patch` | `74b698849f6979c273a2733a61e7f8c3d20f8bb2190bd57800bff0222c7c75f0` | `4a7c0834e333babc76b64d43d83b575845427eae0d96296f8dd9ac6b148245c6` |
| `reports/artifacts/2026-12-05_2149_KST_guardrail-pilot/pilot-metrics.json` | `e5c20d036e1df6457b7ded2ac81599d3c5a06317ffd093cd1e65f60271756b63` | `d97dc2ca1595e5730d2d4734dccecd9b0467cf6e6f6bd0a4bd6c0088e4b9e043` |
| `reports/artifacts/2026-12-05_2149_KST_guardrail-pilot/preregistration.md` | `96170047cd7e9584a1ab3b158b0da99436e520e6bb82d19fc0a6bb1b5412c74f` | `258d01b8fda1a35d9ac36ae796f624ece70e618c8c94e82abd95c708777b7ef3` |
| `reports/artifacts/2026-12-05_2149_KST_guardrail-pilot/slurm-jobs.txt` | `5d6d10a3e2ead7e43a54040273acc33ab68286578f4eabebf208c455c4ac954e` | `40e4e468d6f5eb14014603989df34d03412a5dbf6f38612e02bb9e1ea85de3a9` |
| `reports/artifacts/2026-12-05_2149_KST_guardrail-pilot/source-snapshot.md` | `4ea121408cbdcaa8c5fd2ec64fe778d75be2b25bc98b9fef9efc1cf0d07b8e5d` | `0a7ecf12afd19319af31f6bc1970053edb0745d7f582bf8521a128662c0febc0` |
| `reports/artifacts/2026-12-05_2300_KST_full-guardrail/ct006-shard.sbatch` | `969d15118a2b94cf4473170499412cce5ac4b7e9ac492a73a4344c222b3a9d48` | `3c61ca016d0dbe648ae79f8c99b4a2133501255e530320f2171f6016c7ae4cee` |
| `reports/artifacts/2026-12-05_2300_KST_full-guardrail/full-metrics.json` | `53ea02c3d178c8bde5d64b597b5c46d33c15cd7f7bf3a5f7b9202b4b8d1d8e3d` | `ac34890e833320291c6ab8caffcb54a32ab603b0bf4701998151a2124d1dbe55` |
| `reports/artifacts/2026-12-05_2300_KST_full-guardrail/full-tables.md` | `3710ab681b6f260e43e81f8e719689e0264528be6bfbd524028225bfc0eb97aa` | `df1468cae34e6e8bd389cfffc4581b0688b5336f509982ad858bc711929dd098` |
| `reports/artifacts/2026-12-05_2300_KST_full-guardrail/preregistration.md` | `ef9b3720001fa0c66698879931623849588b235caf6987943196b43483fd1bf7` | `a6a105a890dc5e347876aaff0be54db320b318cead8d3ecd7e36bb34629723ad` |
| `reports/artifacts/2026-12-05_2300_KST_full-guardrail/slurm-jobs.txt` | `3be535d3b46da965f1e990a2a0150c2ee114e0cdb0b11155f34a4adf09d30577` | `283ec5f9563ca898a5ab12636716c71511ee9bae431fc18f6659497a3733fc81` |
| `reports/artifacts/2026-12-05_2300_KST_full-guardrail/source-snapshot.md` | `9aabc3df87479aee0568a17cb9a9adfc50cacd744ea769ad431ea6efef1bda6f` | `d8bf23643a2b694e8f1a540dd17f9d511e8dafd501c256900807a94ef61aea0e` |
| `reports/artifacts/2026-12-06_0700_KST_closeout-audit/agrail-step1-diagnostic.mjs` | `daf1fef0a7ae07c3ef913f051ed61bc8cb08214602d50f1b090b1917653020aa` | `d98c37dd10386515054abe7c260f6bea638e14690146e4d6845126ee4558dd07` |
| `reports/artifacts/2026-12-06_0700_KST_closeout-audit/api-spend-ledger.json` | `b002f8eec9fd8cca9a4ccd9e961e18f1a94820e4c83d8dcb361f4ab2ceeb6cf9` | `50d0311a01108ade0342897c546c6172f02fc536cfa2144bb8efb78a3918254d` |
| `reports/artifacts/2026-12-06_0700_KST_closeout-audit/api-spend-ledger.pre-ct007.bak.json` | `51e8a1717e2d28a894f42e871978f40f6a27932f073dd00785e8eeac07ba636d` | `91bcaa044141505d0025a47e4f0efd71a4009a8e747c76cbf8dc13ee8f359818` |
| `reports/artifacts/2026-12-06_0700_KST_closeout-audit/diagnostic-results.json` | `ee5cd7c2a13be3a4d46a761b66da78103b647c3423f2bcc56bbea7fb20116677` | `5d40e8b31662da5b39071775699566d243c2ab94f5ecd8337a521f899a170ad4` |
| `reports/artifacts/2026-12-06_0700_KST_closeout-audit/diagnostic.sbatch` | `0da05ddef5f4dc5ce7c1beaafdf751f64f0e77fb901140716da9b503464e1491` | `ff4cfc44af7e955b511751f3d2e75f530dba39d8b7058a0a528aaa26c789df71` |
| `reports/artifacts/2026-12-06_0700_KST_closeout-audit/spend-ledger.mjs` | `cd232f6f93e981eb19df7a9ac44240eabd7eeee8dd906bf8824d862416c6ea8b` | `10585f6ee6711f433e7ccf38e30b8ba0a6d218b127d057cc7f8f80fc32168b18` |
| `reports/artifacts/2026-12-06_0700_KST_closeout-audit/spend-ledger.out` | `9e535bb6f019f28efb75876025ad6f98ea40a179629593e1ce13639f0b1186f6` | `979994ae444139a25f6a32538a6a4305d38ad4799898c23f703d6f8b696475e0` |
| `reports/artifacts/2026-12-06_0700_KST_closeout-audit/verify-spend.json` | `8335c3b5b123ede6c5efa9181cb6de3575c89d36904bdc25647e8d2c12462d30` | `4ca2982c5671b82e5a1c940b8b1c8a242453d324405abfcb92428a53f7d637af` |
| `reports/artifacts/2026-12-06_0700_KST_closeout-audit/verify-spend.mjs` | `13aedb16b175eb6e6ba6972aa28db784dfa182cfe91ef7566392a5afc00179d6` | `f314ae5c2f045e6290c3c879b047fc8404d6c31a46055148b22a40be616e2181` |

### 제외한 파일

- `instructions/openrouter-setup.md` (원본 sha256 `e417021796d12262b4e63c756fa86c216b00ad420ee0578d66639a858c63d923`): 사용자 key 입력 절차를 담은 내부 설정 문서.
