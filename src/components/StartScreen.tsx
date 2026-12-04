import { ArchMark } from '../brand/ArchMark.tsx'

type WorkMode = 'furniture' | 'unit'

export function StartScreen({ onChoose }: { onChoose: (mode: WorkMode) => void }) {
  return (
    <section className="start">
      <div className="start-copy">
        <p className="start-kicker">서울과학기술대학교 건축공학전공</p>
        <div className="start-wordmark">
          <ArchMark className="start-mark" />
          <h1>archlayout</h1>
        </div>
        <p className="start-lead">
          평면을 그리고, 가구를 놓고, 자른 자리에서 단면으로 확인합니다.
        </p>
        <div className="start-briefs" aria-label="프로젝트 소개">
          <article className="start-brief">
            <strong>필요성</strong>
            <p>
              비전문가와 1인 가구가 가구를 옮기며 겪는 시행착오를 줄이고, 개방감(여유 면적)을 숫자로 검증할 수 있게 합니다.
            </p>
          </article>
          <article className="start-brief">
            <strong>타겟층</strong>
            <p>
              자취생, 1인 가구, 셀프 인테리어 입문자와, 초기 공간 기획이 필요한 건축·인테리어 전공자를 위한 도구입니다.
            </p>
          </article>
          <article className="start-brief">
            <strong>실용성</strong>
            <p>
              실제 치수 기반 자동 배치 추천, 직관적인 평면·단면 시각화, AutoCAD(DXF/DWG) 도면 즉시 추출로 실무와 이어집니다.
            </p>
          </article>
        </div>
        <div className="start-choices">
          <button type="button" onClick={() => onChoose('furniture')}>
            <span className="start-choice-index">01</span>
            <strong>가구 배치</strong>
            <span>방의 크기와 문·창을 정하고, 가구를 놓고 걸어 봅니다.</span>
          </button>
          <button type="button" onClick={() => onChoose('unit')}>
            <span className="start-choice-index">02</span>
            <strong>평면 시안</strong>
            <span>칸을 이어 붙이고, 자른 위치에서 단면도를 만듭니다.</span>
          </button>
        </div>
      </div>
      <div className="start-preview" aria-hidden="true">
        <SheetDrawing />
      </div>
    </section>
  )
}

function SheetDrawing() {
  return (
    <svg className="start-art" viewBox="0 0 980 740" preserveAspectRatio="xMidYMid meet">
      <rect width="980" height="740" fill="#EFE8DC" />
      <defs>
        <pattern id="start-dots" width="28" height="28" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="0.9" fill="#D4C8B6" />
        </pattern>
      </defs>
      <rect width="980" height="740" fill="url(#start-dots)" />

      <g transform="translate(48 36)">
        <rect x="6" y="8" width="878" height="652" fill="#C9BDAA" />
        <rect width="878" height="652" fill="#FFFDF8" stroke="#1C1916" strokeWidth="1.2" />

        <text x="24" y="32" fill="#8A7F72" fontSize="11" letterSpacing="2.2" fontFamily="Pretendard, sans-serif">
          UNIT PLAN  ·  SECTION A–A′  ·  1:100
        </text>
        <path stroke="#E4D9C8" d="M24 44h830" />

        <g transform="translate(32 68)">
          <text x="0" y="0" fill="#1C1916" fontSize="13" fontWeight="700" fontFamily="Pretendard, sans-serif">PLAN</text>
          <g transform="translate(0 16)" fill="#F4EFE6" stroke="#1C1916" strokeWidth="6.5">
            <path d="M16 16h268v148H172v136H16z" />
          </g>
          <g transform="translate(0 16)" fill="none" stroke="#1C1916" strokeWidth="2">
            <path d="M102 164v32" />
            <path d="M172 164H102" />
          </g>
          <g transform="translate(0 16)" fill="#E8E0D2" stroke="#1C1916" strokeWidth="1.3">
            <rect x="36" y="38" width="104" height="46" />
            <rect x="42" y="44" width="32" height="14" />
            <rect x="80" y="44" width="32" height="14" />
            <rect x="192" y="36" width="72" height="24" />
            <rect x="40" y="200" width="108" height="56" />
            <rect x="52" y="214" width="84" height="20" />
          </g>
          <g transform="translate(0 16)" fill="none" stroke="#1C1916" strokeWidth="1.3">
            <path d="M102 164A36 36 0 0 0 138 128" />
            <path d="M102 164h36" />
          </g>
          <g fill="#8A7F72" fontSize="11" fontFamily="Pretendard, sans-serif">
            <text x="72" y="132">거실</text>
            <text x="208" y="104">주방</text>
            <text x="72" y="236">침실</text>
          </g>
          <g stroke="#C45C26" fill="none" strokeWidth="2">
            <path d="M148 68v258" />
            <path d="M139 68h18M139 326h18" />
          </g>
          <g fill="#C45C26" fontSize="12" fontFamily="Pretendard, sans-serif" fontWeight="700">
            <text x="160" y="76">A</text>
            <text x="160" y="328">A′</text>
          </g>
          <g fill="none" stroke="#B7AB9A" strokeWidth="1.1">
            <path d="M16 16v-14M284 16v-14M16 2h268" />
            <path d="M16 300h-14M16 16h-14M2 16v284" />
          </g>
        </g>

        <g transform="translate(360 68)">
          <text x="0" y="0" fill="#1C1916" fontSize="13" fontWeight="700" fontFamily="Pretendard, sans-serif">SECTION A–A′</text>
          <g transform="translate(8 36)">
            <path fill="#E8E0D2" d="M0 236h470v32H0z" />
            <path fill="#1C1916" d="M36 78h16v158H36zM406 78h16v158H406z" />
            <path fill="#C9BDAA" d="M52 78h354v11H52zM52 225h354v11H52z" />
            <path fill="#F4EFE6" stroke="#1C1916" strokeWidth="1.3" d="M52 89h354v136H52z" />
            <path fill="#DCE8E2" d="M52 168h354v57H52z" />
            <path fill="#E8E0D2" stroke="#1C1916" strokeWidth="1.2" d="M118 184h88v38H118z" />
            <path fill="none" stroke="#1C1916" strokeWidth="1.3" d="M228 89v36M214 125h28" />
            <path fill="none" stroke="#C45C26" strokeWidth="2" strokeDasharray="5 4" d="M220 58v188" />
            <g fill="none" stroke="#B7AB9A" strokeWidth="1.1">
              <path d="M36 78h-16M36 236h-16M20 78v158" />
            </g>
            <g fill="#8A7F72" fontSize="11" fontFamily="Pretendard, sans-serif">
              <text x="62" y="108">SL +2.4</text>
              <text x="62" y="218">FL ±0.0</text>
            </g>
          </g>
        </g>

        <g transform="translate(32 430)">
          <rect width="210" height="110" fill="none" stroke="#1C1916" strokeWidth="1.1" />
          <path stroke="#1C1916" d="M0 26h210M142 26v84" />
          <text x="12" y="18" fill="#1C1916" fontSize="11" fontWeight="700" fontFamily="Pretendard, sans-serif">archlayout</text>
          <text x="12" y="48" fill="#8A7F72" fontSize="10" fontFamily="Pretendard, sans-serif">UNIT 01</text>
          <text x="12" y="66" fill="#8A7F72" fontSize="10" fontFamily="Pretendard, sans-serif">PLAN + SECTION</text>
          <text x="12" y="84" fill="#8A7F72" fontSize="10" fontFamily="Pretendard, sans-serif">SCALE  1:100</text>
          <text x="12" y="102" fill="#C45C26" fontSize="10" fontFamily="Pretendard, sans-serif">CUT A–A′</text>
          <g transform="translate(158 44)">
            <rect width="36" height="36" rx="8" fill="#1C1916" />
            <path fill="#EDE6D9" d="M8 8h20v9H16.8V28H8z" />
            <path stroke="#C45C26" strokeWidth="1.4" d="M18 5v26" />
          </g>
        </g>
      </g>
    </svg>
  )
}
