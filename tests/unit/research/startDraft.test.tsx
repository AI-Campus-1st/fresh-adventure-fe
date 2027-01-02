// AI 소싱 질문 → 리포트 초안 (AI02, be #35): the request body, the error text, and the question box states.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { AskZone } from '../../../src/features/briefing/AskZone';
import { RESEARCH_UNAVAILABLE } from '../../../src/features/research/runResearch';
import { startDraft, startErrorText, startRevision } from '../../../src/features/research/startDraft';
import { ApiError } from '../../../src/services/api/client';

describe('startDraft', () => {
  it('posts the trimmed question in draft mode and resolves with the new research_id', async () => {
    const calls: [string, unknown][] = [];
    const id = await startDraft('  봄에 들여올 과일  ', async (path, body) => {
      calls.push([path, body]);
      return { data: { research_id: 'd1', state: 'queued' }, meta: { as_of: null, sources: [], notes: [] } };
    });
    expect(id).toBe('d1');
    expect(calls).toEqual([['/research', { mode: 'draft', question: '봄에 들여올 과일' }]]);
  });

  it('sends the items on screen with the question (1/2: 후보 비교에서 "이를 바탕으로 리포트")', async () => {
    const calls: [string, unknown][] = [];
    await startDraft('이를 바탕으로 리포트 만들어줘', async (path, body) => {
      calls.push([path, body]);
      return { data: { research_id: 'd2', state: 'queued' }, meta: { as_of: null, sources: [], notes: [] } };
    }, ['V02', 'F03']);
    expect(calls).toEqual([['/research', { mode: 'draft', question: '이를 바탕으로 리포트 만들어줘', item_ids: ['V02', 'F03'] }]]);
  });

  it('rejects when the post fails', async () => {
    await expect(
      startDraft('q', async () => {
        throw new ApiError(500, 'internal_error', 'boom');
      }),
    ).rejects.toBeInstanceOf(ApiError);
  });
});

describe('startErrorText', () => {
  it('says the AI is not connected when the route is missing', () => {
    for (const status of [404, 405, 501]) expect(startErrorText(new ApiError(status, null, 'x'))).toBe(RESEARCH_UNAVAILABLE);
  });

  it('repeats other errors', () => {
    expect(startErrorText(new ApiError(422, 'validation_error', '질문이 너무 길어요'))).toBe('질문을 보내지 못했어요. (질문이 너무 길어요)');
    expect(startErrorText('offline')).toBe('질문을 보내지 못했어요. (offline)');
  });
});

describe('AskZone question length', () => {
  it('stops the question box at 500 characters', () => {
    const html = renderToStaticMarkup(<AskZone chipsLabel="x" questions={[]} onSend={() => {}} />);
    expect(html).toContain('maxLength="500"');
  });
});

describe('AskZone while sending', () => {
  it('waits while sending and shows the last error', () => {
    const busy = renderToStaticMarkup(<AskZone chipsLabel="x" questions={[]} onSend={() => {}} busy />);
    expect(busy).toContain('질문을 보내고 있어요.');
    expect(busy).not.toContain('data-testid="ask-error"');
    const failed = renderToStaticMarkup(<AskZone chipsLabel="x" questions={[]} onSend={() => {}} error="질문을 보내지 못했어요. (x)" />);
    expect(failed).toMatch(/role="alert" data-testid="ask-error">질문을 보내지 못했어요\. \(x\)</);
  });
});

describe('startRevision', () => {
  it('posts the parent and memos without a mode, so the new record keeps the parent mode', async () => {
    const calls: [string, unknown][] = [];
    const id = await startRevision('d1', ['참외 빼고'], async (path, body) => {
      calls.push([path, body]);
      return { data: { research_id: 'd2', state: 'queued' }, meta: { as_of: null, sources: [], notes: [] } };
    });
    expect(id).toBe('d2');
    expect(calls).toEqual([['/research', { parent_research_id: 'd1', notes: ['참외 빼고'] }]]);
  });
});

