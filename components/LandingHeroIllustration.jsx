export default function LandingHeroIllustration() {
  return (
    <svg
      viewBox="0 0 1440 420"
      role="img"
      aria-label="Nordisk vinterfjell med snøkledde topper, granskog og parallelle skispor som strekker seg innover i dalen"
      preserveAspectRatio="xMidYMax slice"
      style={{ width: '100%', height: 'auto', display: 'block' }}
    >
      <defs>
        <linearGradient id="spSkyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#e7f2fa" stopOpacity="0" />
          <stop offset="48%" stopColor="#cfe3f4" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#b9d6ee" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="spSunGlow" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#e0f0fc" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="spFarMtn" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#7ca3c4" />
          <stop offset="100%" stopColor="#b9d3e8" />
        </linearGradient>
        <linearGradient id="spMidMtn" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#275073" />
          <stop offset="100%" stopColor="#6a95b8" />
        </linearGradient>
        <linearGradient id="spNavyMtn" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#0e314f" />
          <stop offset="100%" stopColor="#224c70" />
        </linearGradient>
        <linearGradient id="spSnowField" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#eaf3fa" />
          <stop offset="52%" stopColor="#f8fbfe" />
          <stop offset="100%" stopColor="#ffffff" />
        </linearGradient>
        <linearGradient id="spTrackShade" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0c2941" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#0284c7" stopOpacity="0.22" />
        </linearGradient>
      </defs>

      {/* Atmosfærisk bakgrunn */}
      <rect x="0" y="0" width="1440" height="420" fill="url(#spSkyGrad)" />
      <circle cx="980" cy="118" r="140" fill="url(#spSunGlow)" />

      {/* Fjerneste fjellkjede */}
      <path
        d="M0 248 L128 168 L226 212 L364 134 L486 196 L640 116 L760 182 L914 102 L1054 176 L1182 118 L1312 184 L1440 132 L1440 310 L0 310 Z"
        fill="url(#spFarMtn)"
        opacity="0.72"
      />
      {/* Snøflater på fjerne topper */}
      <path d="M364 134 L394 174 L356 164 L326 176 Z" fill="#f1f7fc" opacity="0.88" />
      <path d="M640 116 L688 172 L646 156 L618 170 L592 162 Z" fill="#f5f9fd" opacity="0.92" />
      <path d="M914 102 L976 162 L928 148 L900 162 L866 150 Z" fill="#ffffff" opacity="0.92" />
      <path d="M1182 118 L1234 170 L1186 154 L1144 166 Z" fill="#f4f8fc" opacity="0.88" />

      {/* Mellomste fjellmassiv */}
      <path
        d="M0 278 L92 198 L212 248 L344 170 L466 238 L612 168 L748 240 L892 152 L1026 232 L1142 174 L1284 242 L1392 184 L1440 212 L1440 330 L0 330 Z"
        fill="url(#spMidMtn)"
      />
      {/* Snøflater og lyskammere */}
      <path d="M92 198 L142 232 L102 222 L66 236 Z" fill="#e9f2fa" opacity="0.82" />
      <path d="M344 170 L402 216 L354 202 L318 220 Z" fill="#eff6fc" opacity="0.9" />
      <path d="M612 168 L676 218 L624 204 L584 218 Z" fill="#edf5fb" opacity="0.84" />
      <path d="M892 152 L968 214 L908 198 L858 214 Z" fill="#f4f9fd" opacity="0.92" />
      <path d="M1142 174 L1204 218 L1152 204 L1112 216 Z" fill="#ecf4fb" opacity="0.84" />

      {/* Nærmere marineblå åsrygg på begge sider */}
      <path
        d="M0 242 Q180 206 392 272 Q580 326 780 294 Q1020 256 1230 228 Q1348 212 1440 232 L1440 360 L0 360 Z"
        fill="url(#spNavyMtn)"
      />

      {/* Liten fjellstue-silhuett i dalen for menneskelig målestokk */}
      <g opacity="0.65" transform="translate(812, 268)">
        <polygon points="0,12 16,2 32,12 32,22 0,22" fill="#e2effa" />
        <rect x="6" y="13" width="5" height="5" fill="#0c2941" />
        <rect x="19" y="13" width="6" height="5" fill="#0c2941" />
      </g>

      {/* Stiliserte norske grantrær langs venstre og høyre skogkant */}
      <g fill="#0a243a">
        <path d="M52 288 L62 246 L72 288 Z M54 274 L62 238 L70 274 Z" />
        <path d="M84 294 L97 242 L110 294 Z M87 278 L97 230 L107 278 Z" />
        <path d="M124 298 L134 256 L144 298 Z" />
        <path d="M168 302 L177 268 L186 302 Z" />
        <path d="M1238 286 L1249 242 L1260 286 Z M1241 270 L1249 230 L1257 270 Z" />
        <path d="M1274 282 L1288 228 L1302 282 Z M1278 264 L1288 214 L1298 264 Z" />
        <path d="M1324 288 L1335 244 L1346 288 Z" />
        <path d="M1368 292 L1381 242 L1394 292 Z" />
      </g>

      {/* Snølandskap i forgrunnen */}
      <path
        d="M0 306 Q260 282 540 318 Q840 356 1160 298 Q1310 272 1440 288 L1440 420 L0 420 Z"
        fill="url(#spSnowField)"
      />
      <path
        d="M0 342 Q320 312 690 352 Q1040 390 1440 326 L1440 420 L0 420 Z"
        fill="#ffffff"
        opacity="0.72"
      />

      {/* Dype skyggelinjer i snødyner */}
      <path
        d="M0 312 Q280 288 552 322 Q760 348 920 330"
        fill="none"
        stroke="#c9ddec"
        strokeWidth="2"
        opacity="0.75"
      />

      {/* Parallelle klassiske skispor som sveiper fra forgrunn innover i dalen */}
      <g fill="none" strokeLinecap="round">
        {/* Spor 1 */}
        <path
          d="M270 420 C440 388, 620 358, 760 332 C840 318, 902 308, 956 300"
          stroke="#9ec2df"
          strokeWidth="6.5"
          opacity="0.58"
        />
        <path
          d="M270 420 C440 388, 620 358, 760 332 C840 318, 902 308, 956 300"
          stroke="#0c2941"
          strokeWidth="2.4"
          opacity="0.28"
        />
        {/* Spor 2 */}
        <path
          d="M326 420 C492 388, 662 358, 788 332 C860 318, 916 308, 968 300"
          stroke="#9ec2df"
          strokeWidth="6.5"
          opacity="0.58"
        />
        <path
          d="M326 420 C492 388, 662 358, 788 332 C860 318, 916 308, 968 300"
          stroke="#0c2941"
          strokeWidth="2.4"
          opacity="0.28"
        />

        {/* Svakere nabospor / skøytetrase */}
        <path
          d="M415 420 C562 390, 710 360, 822 332 C882 317, 932 307, 982 300"
          stroke="#0284c7"
          strokeWidth="2.2"
          strokeDasharray="16 14"
          opacity="0.22"
        />
      </g>

      {/* Subtile stavtak-merker ved siden av hovedsporet */}
      <g fill="#7aa4c4" opacity="0.4">
        <ellipse cx="364" cy="406" rx="4.5" ry="1.8" />
        <ellipse cx="424" cy="396" rx="4" ry="1.6" />
        <ellipse cx="484" cy="386" rx="3.8" ry="1.5" />
        <ellipse cx="546" cy="375" rx="3.5" ry="1.4" />
        <ellipse cx="608" cy="364" rx="3" ry="1.2" />
        <ellipse cx="292" cy="404" rx="4.5" ry="1.8" />
        <ellipse cx="352" cy="394" rx="4" ry="1.6" />
        <ellipse cx="412" cy="384" rx="3.8" ry="1.5" />
        <ellipse cx="476" cy="373" rx="3.5" ry="1.4" />
        <ellipse cx="540" cy="362" rx="3" ry="1.2" />
      </g>
    </svg>
  );
}
