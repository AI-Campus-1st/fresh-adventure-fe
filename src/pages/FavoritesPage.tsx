// 즐겨찾기 › 리포트 (DESIGN §14.6). Filled from GET /v1/reports once it exists.
import { EmptyScene } from '../components/common/EmptyScene';
import { PageHead } from '../components/common/PageHead';

export function FavoritesPage() {
  return (
    <>
      <PageHead icon="package.png" title="즐겨찾기 · 리포트" description="보석을 눌러 즐겨찾기한 완성 리포트를 모아 봐요. 초안은 들어가지 않아요." />
      <EmptyScene>아직 즐겨찾기한 리포트가 없어요. 완성된 리포트 제목 옆이나 대화 화면의 빈 보석을 누르면 여기에 모여요.</EmptyScene>
    </>
  );
}
