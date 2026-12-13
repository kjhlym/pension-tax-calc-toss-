import { defineConfig } from '@apps-in-toss/web-framework/config';

/**
 * 앱인토스(SDK 3.x) 프로젝트 설정
 * - appName 은 앱인토스 콘솔에 등록한 이름과 정확히 같아야 업로드됩니다.
 * - 콘솔 규칙상 appName 에 'toss' 를 넣을 수 없어 `pension-tax-calc` 로 둡니다
 *   (intoss-private://pension-tax-calc 로 테스트).
 * - 권한 요청 없음: 입력값은 기기 안에서만 계산하고 서버로 보내지 않습니다.
 */
export default defineConfig({
  appName: 'pension-tax-calc',
  webView: {},
  permissions: [],
  webBundleDir: 'dist',
});
