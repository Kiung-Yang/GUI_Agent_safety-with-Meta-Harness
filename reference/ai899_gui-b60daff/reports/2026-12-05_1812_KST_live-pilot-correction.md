# CT-003 보고서 정정 — source packaging 요청 시간

- 작성: Server Codex / 2026-12-05 18:12 Asia/Seoul
- 대상: [CT-003 보고서](2026-12-05_1801_KST_live-pilot.md), commit `facdb622becf0c9d0e397b6486808273bb80fa62`.

원 보고서에서 source snapshot Slurm script의 요청 시간을 **1분**으로 적었으나 실제 `package_snapshot.sbatch`는 `--time=00:02:00`, 즉 **2분**을 요청했다. Script 원문을 대조해 확인했다. CPU1 /128MB /GPU0, 실제 elapsed1초와 COMPLETED0:0은 원 보고서대로다.

이 정정은 source packaging의 요청 시간 표기에만 해당한다. Key probe의 파일 존재/readable=false, 인증·유료 smoke·pilot NOT RUN, 실제 model 요청0/비용$0, 구현 SHA와 source snapshot hash는 바뀌지 않는다. 기존 보고서는 append-only 규칙에 따라 수정하지 않았다.
