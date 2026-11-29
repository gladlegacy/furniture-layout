type WorkMode = 'furniture' | 'unit'

export function StartScreen({ onChoose }: { onChoose: (mode: WorkMode) => void }) {
  return (
    <section className="start">
      <div className="start-copy">
        <p className="start-kicker">서울과학기술대학교 건축공학전공</p>
        <h1>가구배치</h1>
        <p>방의 크기를 정하고 가구를 놓거나, 평면 시안에서 공간을 이어 붙입니다.</p>
        <div className="start-choices">
          <button type="button" onClick={() => onChoose('furniture')}>
            <strong>가구 배치</strong>
            <span>방 모양과 문, 창문을 정하고 가구를 놓습니다.</span>
          </button>
          <button type="button" onClick={() => onChoose('unit')}>
            <strong>평면 시안</strong>
            <span>칸을 옮기고 가로와 세로를 바꿉니다.</span>
          </button>
        </div>
      </div>
      <div className="start-preview" aria-hidden="true">
        <FloorDrawing />
      </div>
    </section>
  )
}

function FloorDrawing() {
  return (
    <svg className="start-art" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
      <rect width="1440" height="900" fill="#ececec" />
      <g fill="#f7f7f7" stroke="#171717" strokeWidth="10">
        <rect x="80" y="70" width="540" height="340" />
        <rect x="620" y="70" width="280" height="230" />
        <rect x="900" y="70" width="460" height="400" />
        <rect x="80" y="410" width="820" height="420" />
        <rect x="900" y="470" width="460" height="360" />
      </g>
      <g fill="none" stroke="#171717" strokeWidth="10">
        <path d="M620 300V410" />
        <path d="M900 470V410" />
        <path d="M80 410H250" />
        <path d="M390 410H900" />
      </g>
      <g fill="none" stroke="#a3a3a3" strokeWidth="2">
        <path d="M180 70v16M430 70v16M180 86h250" />
        <path d="M1360 160h-16M1360 320h-16M1344 160v160" />
        <path d="M180 830v-16M500 830v-16M180 814h320" />
      </g>
      <g fill="none" stroke="#171717" strokeWidth="2">
        <path d="M250 410A72 72 0 0 0 322 338" />
        <path d="M250 410h72" />
        <path d="M1040 790A70 70 0 0 1 1110 720" />
        <path d="M1040 790h70" />
        <path d="M1180 830A78 78 0 0 0 1258 752" />
        <path d="M1180 830h78" />
      </g>
      <g fill="#e7e7e7" stroke="#171717" strokeWidth="2">
        <rect x="140" y="120" width="240" height="200" />
        <rect x="160" y="140" width="70" height="36" />
        <rect x="250" y="140" width="70" height="36" />
        <rect x="960" y="110" width="360" height="28" />
        <rect x="1020" y="190" width="160" height="90" />
        <rect x="220" y="560" width="380" height="180" />
        <rect x="260" y="600" width="280" height="70" />
        <rect x="300" y="690" width="170" height="28" />
      </g>
      <g fill="#fff" stroke="#171717" strokeWidth="2">
        <rect x="980" y="690" width="180" height="28" />
        <circle cx="1230" cy="640" r="22" />
      </g>
    </svg>
  )
}
