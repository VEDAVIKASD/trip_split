/** Original vector scenery. All moving objects use the same landscape coordinate space. */
export default function Scene({ step }: { step: number }) {
  return (
    <svg
      className="journey-art"
      viewBox="0 0 680 430"
      role="img"
      aria-label={
        [
          "An illustrated express train below the Aravalli hills",
          "A train heading across Rajasthan",
          "An aircraft climbing over the hills",
          "An orange touring bus on the mountain road",
          "The bus arrives at its final destination",
        ][step]
      }
    >
      <defs>
        <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse">
          <path d="M-1 6 6 -1M4 8 8 4" stroke="#55534a" strokeWidth=".7" />
        </pattern>
        <pattern
          id="windows"
          width="28"
          height="28"
          patternUnits="userSpaceOnUse"
        >
          <rect x="3" y="4" width="19" height="14" rx="2" fill="#31332d" />
          <path d="m6 16 10-10" stroke="#aaa994" />
        </pattern>
        <pattern
          id="sleepers"
          width="18"
          height="5"
          patternUnits="userSpaceOnUse"
        >
          <path d="m3 0-2 5" stroke="#4f5046" strokeWidth="3" />
        </pattern>
      </defs>
      <circle cx="474" cy="106" r="50" fill="#ec6633" />
      <g stroke="#83857b" strokeWidth="1" fill="none">
        <path d="M14 220 120 159 165 172 264 120 323 165 383 135 414 152 496 107 575 155 662 111" />
        <path d="m11 238 116-76 41 19 92-46 72 43 48-32 33 17 87-47 76 49 89-39" />
      </g>
      <path
        d="M0 284 83 230 146 225 208 186 240 192 329 132 383 183 431 169 500 196 557 173 680 209V306H0Z"
        fill="#dddccd"
        stroke="#777a69"
      />
      <path
        d="m74 264 90-33 164-99-40 67 52-24-38 36 84-27-28 26 74-41-34 32 102-5-147 58-37 26H74Z"
        fill="url(#hatch)"
      />
      <g fill="none" stroke="#8e9081">
        {Array.from({ length: 8 }, (_, i) => (
          <path
            key={i}
            d={
              "M0 " +
              (283 + i * 3) +
              " Q124 " +
              (206 + i * 6) +
              " 225 " +
              (260 + i * 3) +
              " T437 " +
              (242 + i * 4) +
              " T680 " +
              (235 + i * 5)
            }
          />
        ))}
      </g>
      <g fill="#b1b2a1" stroke="#737669">
        <path d="M418 258v-28h12v-15h6v15h12v-22h16v22h10v-12h12v12h8v28Z" />
        <path d="M442 208q13-22 26 0Zm-14 8q5-12 11 0Zm45 2q7-14 14 0Z" />
      </g>
      <g stroke="#747669" fill="#f5f2eb">
        <path d="M32 260v-75h5v75M17 192h41m-22-7 18 7M116 251v-69h4v69m-20-61h38" />
        <path fill="none" d="M0 185q19 7 34 6 44 13 83-2 40 10 78-7" />
      </g>
      <g className="track" stroke="#35382f">
        <path d="M0 310H680M0 315H680" />
        <rect
          y="315"
          width="680"
          height="5"
          fill="url(#sleepers)"
          stroke="none"
        />
      </g>
      <g
        className="vehicle train"
        transform="translate(54 227)"
        stroke="#34372f"
        strokeWidth="2"
      >
        <g fill="#df713f">
          <path d="M15 19h138v51H7V31q0-10 8-12Z" />
          <path d="M165 19h140v51H160V26Z" />
          <path d="M319 20h94q19 0 35 17l27 24q3 7-6 10H314Z" />
        </g>
        <g fill="#f1ebd6">
          <path d="M9 29h144v26H9Zm152 0h144v26H161Zm155 0h102l24 22H316Z" />
        </g>
        <path
          d="M12 32h138v20H12Zm153 0h136v20H165Zm154 0h86v20h-86Z"
          fill="url(#windows)"
          stroke="none"
        />
        <path d="m412 30 15 1 19 18-22-1Z" fill="#373c36" />
        <g fill="#3a3c36">
          {[22, 126, 180, 277, 335, 440].map((x) => (
            <g key={x}>
              <circle cx={x} cy="73" r="7" />
              <circle cx={x + 9} cy="73" r="6" />
            </g>
          ))}
        </g>
        <path d="M10 62h139m16 0h137m14 0h143" stroke="#773a25" />
        <path d="M56 14h59m85 0h53m84-1h38l9 6" fill="none" />
      </g>
      <path
        className="skyroute"
        d="M72 186Q310 -16 612 121"
        fill="none"
        stroke="#a96846"
        strokeDasharray="550"
        opacity="0"
      />
      <g
        className="vehicle plane"
        transform="translate(200 155)"
        stroke="#34372f"
        strokeWidth="2"
      >
        <path
          d="m0 43 72 3 81-12 47-3q14-1 26 7-5 9-26 13L97 66 20 61Z"
          fill="#e9e6d7"
        />
        <path
          d="m81 46 55-54 13-1-29 52M93 59l-30 50 16-1 61-54M18 47 3 12l14 1 36 34"
          fill="#df713f"
        />
        <path d="m154 41 48-6" strokeDasharray="4 4" strokeWidth="4" />
      </g>
      <g
        className="vehicle bus"
        transform="translate(220 241)"
        stroke="#393b33"
        strokeWidth="2"
      >
        <rect x="1" y="4" width="182" height="58" rx="10" fill="#d97442" />
        <rect
          x="8"
          y="12"
          width="147"
          height="23"
          rx="2"
          fill="url(#windows)"
        />
        <path d="M159 12h13l6 22h-19Z" fill="#454b43" />
        <path d="M8 44h166" stroke="#f3e6c5" strokeWidth="5" />
        {[33, 148].map((x) => (
          <g key={x}>
            <circle cx={x} cy="62" r="10" fill="#353832" />
            <circle cx={x} cy="62" r="4" fill="#b1b1a5" />
          </g>
        ))}
      </g>
      <g
        fontFamily="monospace"
        fontSize="10"
        letterSpacing="1.5"
        fill="#55594d"
      >
        <path d="M42 352h598" stroke="#a19f8e" strokeDasharray="2 5" />
        {["DELHI", "JAIPUR", "PUSHKAR", "UDAIPUR"].map((c, i) => (
          <g key={c} transform={"translate(" + (43 + i * 193) + " 352)"}>
            <circle r="4" fill={i <= step ? "#db602c" : "#b4b3a4"} />
            <text
              y="23"
              textAnchor={i === 0 ? "start" : i === 3 ? "end" : "middle"}
            >
              {c}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}
