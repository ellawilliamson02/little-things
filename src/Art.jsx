import React from "react";
export function Brand() {
  return (
    <div className="brand">
      <span>
        Little Things
        <svg viewBox="0 0 25 25">
          <path
            fill="#dd477a"
            d="M12 0Q13 11 25 11Q14 13 13 25Q11 14 0 14Q11 11 12 0"
          />
        </svg>
      </span>
      <em>from ella margaret</em>
    </div>
  );
}
export function Cup() {
  return (
    <svg
      className="cup"
      aria-hidden="true"
      viewBox="0 0 210 139"
      fill="none"
      stroke="#482925"
      strokeWidth="2.7"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        <clipPath id="cup">
          <path d="M45 48Q54 118 108 113Q153 112 157 47Z" />
        </clipPath>
      </defs>
      <g transform="rotate(-6 100 72)">
        <ellipse cx="103" cy="111" rx="83" ry="18" fill="#b4d9f1" />
        <ellipse cx="102" cy="109" rx="60" ry="11" strokeWidth="1.6" />
        <path
          fill="#ff99bb"
          fillRule="evenodd"
          d="M151 58C200 19 211 94 143 94L144 84C189 83 189 42 154 71Z"
        />
        <path d="M82 102v12q23 8 44 0v-15" fill="#e16b89" />
        <path d="M45 48Q54 118 108 113Q153 112 157 47Z" fill="#ffa0c0" />
        <g clipPath="url(#cup)" stroke="none" fill="#a42c45">
          {[0, 1, 2].map((r) =>
            [0, 1, 2, 3, 4].map((v) => (
              <circle
                key={v}
                r="5"
                cx={53 + v * 24 + (r % 2) * 12}
                cy={65 + r * 18}
              />
            )),
          )}
        </g>
        <ellipse cx="101" cy="48" rx="56" ry="12" fill="#ffdfd5" />
        <path fill="#673e31" d="M51 53Q95 36 151 53Q111 67 51 53Z" />
        <path
          strokeWidth="2"
          d="M83 34C69 23 96 21 85 8M108 32C96 21 119 18 109 5"
        />
      </g>
      <g fill="#e75183" stroke="none">
        <path d="M30 21Q31 35 46 36Q32 37 30 50Q28 37 16 36Q28 34 30 21M169 4Q169 15 180 16Q170 18 169 27Q167 17 158 16Q168 15 169 4" />
        <circle cx="15" cy="64" r="3" />
        <circle cx="147" cy="17" r="3" />
      </g>
    </svg>
  );
}
export function Cat() {
  return (
    <svg
      className="cat"
      aria-hidden="true"
      viewBox="0 0 170 119"
      fill="none"
      stroke="#462b26"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.4"
    >
      <path d="M33 89Q14 82 24 60C39 32 12 35 12 50" strokeWidth="9" />
      <path fill="#452923" d="M29 90C21 39 84 30 111 62L129 98Q41 114 29 90" />
      <path
        fill="#452923"
        d="M88 68L84 24L105 40Q117 35 129 41L150 26L146 66C147 97 84 95 88 68Z"
      />
      <path
        stroke="#fff9ed"
        d="M96 61Q101 66 107 60M126 60Q132 65 137 59M113 68L116 70L119 68M50 95Q48 75 67 75"
      />
      <path d="M98 68L76 64M98 72L78 76M135 67L157 62M136 71L158 74" />
      <path
        fill="#fd99bd"
        d="M96 86Q62 57 68 93L95 90Q119 116 120 85Q118 79 96 86M95 87L73 108L88 104L94 112L100 89"
      />
      <path
        fill="#f3cc62"
        d="M50 8Q51 24 65 24Q50 25 49 39Q47 26 34 24Q50 23 50 8Z"
      />
    </svg>
  );
}
