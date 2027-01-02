import { EmptyScene } from '../components/common/EmptyScene';
import { toHash } from '../app/router';

export function NotFoundPage() {
  return (
    <EmptyScene>
      없는 화면이에요. <a href={toHash('ai')}>이번 주 브리핑</a>으로 돌아가요.
    </EmptyScene>
  );
}
