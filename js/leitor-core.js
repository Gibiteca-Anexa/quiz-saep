// Núcleo de leitura das placas C2 (DICT_4X4_100). Usado na página e nos testes.
const LeitorPlacas = (() => {
  // Arestas do marcador na ordem do OpenCV: 0 topo, 1 direita, 2 base, 3 esquerda
  // (o marcador está impresso em pé nas duas faces).
  const LETRAS_CERTEZA = ['A', 'B', 'C', 'D'];
  const LETRAS_DUVIDA = ['A', 'D', 'C', 'B']; // verso espelhado: B e D trocam
  function criar(cv) {
    const dict = cv.getPredefinedDictionary(cv.DICT_4X4_100);
    const p = new cv.aruco_DetectorParameters();
    p.minMarkerPerimeterRate = 0.012;     // aceita marcadores pequenos (alunos longe)
    p.adaptiveThreshWinSizeMin = 3;
    p.adaptiveThreshWinSizeMax = 43;
    p.adaptiveThreshWinSizeStep = 10;
    p.cornerRefinementMethod = 1;          // CORNER_REFINE_SUBPIX
    p.errorCorrectionRate = 0.15;          // quase sem correção de bits: evita ler um número errado
    p.maxErroneousBitsInBorderRate = 0.2;
    const rp = new cv.aruco_RefineParameters(10, 3, true);
    const det = new cv.aruco_ArucoDetector(dict, p, rp);
    function ler(gray) {
      const corners = new cv.MatVector(), ids = new cv.Mat(), rej = new cv.MatVector();
      const out = [];
      try {
        det.detectMarkers(gray, corners, ids, rej);
        for (let i = 0; i < ids.rows; i++) {
          const id = ids.data32S[i];
          const c = corners.get(i).data32F;
          const pts = [[c[0], c[1]], [c[2], c[3]], [c[4], c[5]], [c[6], c[7]]];
          const cx = (c[0] + c[2] + c[4] + c[6]) / 4, cy = (c[1] + c[3] + c[5] + c[7]) / 4;
          let best = 0, bestY = Infinity;
          for (let k = 0; k < 4; k++) {
            const a = pts[k], b = pts[(k + 1) % 4];
            const mx = (a[0] + b[0]) / 2 - cx, my = (a[1] + b[1]) / 2 - cy;
            const ny = my / (Math.hypot(mx, my) || 1);
            if (ny < bestY) { bestY = ny; best = k; }
          }
          const duvida = id >= 50;
          const aluno = duvida ? id - 50 : id;
          let lado = 0;
          for (let k = 0; k < 4; k++) { const a = pts[k], b = pts[(k + 1) % 4]; lado += Math.hypot(a[0] - b[0], a[1] - b[1]) / 4; }
          // inclinação: quanto a borda de cima foge da horizontal (graus)
          const inclin = Math.round(Math.acos(Math.min(1, -bestY)) * 180 / Math.PI);
          out.push({ id, aluno, duvida, letra: (duvida ? LETRAS_DUVIDA : LETRAS_CERTEZA)[best], pts, cx, cy, lado, inclin });
        }
      } finally { corners.delete(); ids.delete(); rej.delete(); }
      return out;
    }
    return { ler };
  }
  return { criar };
})();
if (typeof module !== 'undefined') module.exports = LeitorPlacas;
if (typeof globalThis !== 'undefined') globalThis.LeitorPlacas = LeitorPlacas; // acesso a partir dos módulos do app
