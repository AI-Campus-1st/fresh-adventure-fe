// 기록 (DESIGN §13.1): conversations started in AI 소싱 and their reports. Filled from GET /v1/reports once it exists.
import { EmptyScene } from '../components/common/EmptyScene';
import { PageHead } from '../components/common/PageHead';
import { toHash } from '../app/router';

export function HistoryPage() {
  return (
    <>
      <PageHead icon="spiral_notepad.png" title="기록" description="AI 소싱에서 시작한 대화와 그 대화에서 만든 리포트예요." />
      <EmptyScene>
        아직 대화가 없어요. <a href={toHash('ai')}>AI 소싱</a>에서 질문하면 여기에 기록돼요.
      </EmptyScene>
    </>
  );
}
