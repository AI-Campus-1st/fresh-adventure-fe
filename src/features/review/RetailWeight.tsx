// ① 시세 참고 아래 '1개 무게' 칸 (BUSINESS_ANALYTICS §5.5.1, fe #61). KAMIS 대형마트 가격이 개·포기 단위인 품목(사과·감귤·단감·
// 참외·복숭아·배추·무)만 보여요. MD가 1개 무게를 넣으면 서버가 1kg 가격을 계산해요. 팀이 정한 무게는 없어서 빈칸으로 시작해요.
// 참고값이라 판매가를 채우거나 목표 원가에 쓰지 않아요. 요청을 따로 보내서, 무게를 잘못 넣어도 목표 원가 계산은 그대로예요.
import { useEffect, useState } from 'react';
import { ApiError, apiPost } from '../../services/api/client';
import type { MarketOverview, TargetPlanBody } from '../../services/api/simulationTypes';
import { RETAIL_PER_KG, RETAIL_PIECE, wonK } from './labels';

const KEY = (itemId: string) => `fa.review.weight.${itemId}`;
const WAIT_MS = 300; // typing pause before asking the server

/** '10개' → '개', '1포기' → '포기'. 무게 단위(kg)와 판매가도 1개 기준인 수박은 null: 이 칸이 필요 없어요. */
export function pieceUnit(retail: MarketOverview['retail'] | null | undefined, unitWord: string): string | null {
  if (unitWord === '개') return null;
  return /^\d+(개|포기)$/.exec(retail?.unit ?? '')?.[1] ?? null;
}

/** 보낼 값. 빈칸이나 아직 치는 중인 '0.'은 null(보내지 않음), 숫자가 아닌 글은 그대로 보내 서버 안내를 받아요. */
export function weightValue(raw: string): number | string | null {
  const s = raw.trim();
  if (s === '' || s.endsWith('.')) return null;
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : s;
}

type Got = { weight: string; perKg: number | null; err: string | null };

/** 무게 칸 아래 한 줄: 결과, 오류, 또는 비교할 수 없다는 안내(§5.7 문구 그대로). */
export function weightLine(raw: string, got: Got | null): { text: string; bold?: string; err?: boolean } {
  if (weightValue(raw) === null) return { text: RETAIL_PIECE };
  if (got?.weight !== raw) return { text: '계산 중…' };
  if (got.err) return { text: got.err, err: true };
  return got.perKg === null ? { text: RETAIL_PIECE } : { bold: `1kg에 ${wonK(got.perKg)}`, text: RETAIL_PER_KG };
}

export function RetailWeight({ itemId, piece }: { itemId: string; piece: string }) {
  const [raw, setRaw] = useState(() => {
    try {
      return localStorage.getItem(KEY(itemId)) ?? '';
    } catch {
      return '';
    }
  });
  const [got, setGot] = useState<Got | null>(null);
  useEffect(() => {
    try {
      localStorage.setItem(KEY(itemId), raw);
    } catch {
      /* storage blocked */
    }
    const value = weightValue(raw);
    if (value === null) return;
    const ctrl = new AbortController();
    const empty = { value: null, source: null, checked_on: null };
    const t = window.setTimeout(() => {
      apiPost<TargetPlanBody>(
        '/simulations/target-plan',
        {
          item_id: itemId,
          assumptions: { selling_price: empty, purchase_price: empty, quantity: empty, retail_unit_weight_kg: { ...empty, value } },
        },
        { signal: ctrl.signal },
      )
        .then((b) => setGot({ weight: raw, perKg: b.data.overview?.retail?.per_kg ?? null, err: null }))
        .catch((e: unknown) => {
          if (ctrl.signal.aborted) return;
          setGot({ weight: raw, perKg: null, err: e instanceof ApiError ? e.message.replace(/^한 개 무게: /, '') : '계산하지 못했어요.' });
        });
    }, WAIT_MS);
    return () => {
      window.clearTimeout(t);
      ctrl.abort();
    };
  }, [itemId, raw]);
  const line = weightLine(raw, got);
  return (
    <div className="ts-weight">
      <label>
        <span>대형마트 1{piece} 무게 (선택)</span>
        <span className="ts-box">
          <input inputMode="decimal" autoComplete="off" placeholder="직접 입력" value={raw} onChange={(e) => setRaw(e.target.value.replace(/[,\s]/g, ''))} />
          <em>kg</em>
        </span>
      </label>
      <p className={line.err ? 'ts-err' : undefined} aria-live="polite">
        {line.bold && <b>{line.bold}</b>} {line.text}
      </p>
    </div>
  );
}
