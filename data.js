// Agentes padrão do mural (quem usa o botão "Editar" pode mudar tudo isso pelo site).
// img = retrato do mural · corpo = arte de corpo inteiro da ficha (opcional)
// base = dados iniciais da ficha (valem até a pessoa editar; depois vale o que está salvo).
const AGENTES = [
  { id: "noah", nome: "Noah", img: "img/p2.png", base: {
      nome: "Noah Smith", origem: "Mercenário", classe: "Especialista", trilha: "Atirador de Elite", nex: 65,
      agi: 2, for: 1, vig: 2, int: 3, pre: 2,
      pv: 78, pvMax: 78, pe: 65, peMax: 65, san: 64, sanMax: 64, dt: 25,
      armas: [
        { n: "Carabina", b: 16, d: "", c: "", a: "", e: "" },
        { n: "Glock 380", b: 20, d: "", c: "", a: "", e: "" }
      ] } },
  { id: "morgana", nome: "Morgana", img: "img/p8.png", corpo: "img/body_morgana.png", base: { nome: "Morgana" } },
  { id: "gary",    nome: "Gary",    img: "img/p6.png", corpo: "img/body_gary.png",    base: { nome: "Gary" } },
  { id: "jason",   nome: "Jason",   img: "img/p9.png", corpo: "img/body_jason.png",   base: { nome: "Jason" } },
  { id: "levia",   nome: "Lévia",   img: "img/p1.png", corpo: "img/body_levia.png",   base: { nome: "Lévia" } }
];
