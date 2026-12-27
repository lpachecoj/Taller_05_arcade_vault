// Datos mock compartidos (portado de references/templates/data.jsx)

export type Categoria = "ARCADE" | "PUZZLE" | "SHOOTER" | "VERSUS";
export type Color = "cyan" | "magenta" | "yellow" | "green";

export interface Juego {
  id: string;
  title: string;
  short: string;
  long: string;
  cat: Categoria;
  cover: string;
  color: Color;
}

export interface Usuario {
  name: string; // máx. 10 caracteres, mayúsculas
}

export const GAMES: Juego[] = [
  {
    id: "bloque-buster",
    title: "BLOQUE BUSTER",
    short: "Rebota la pelota y destruye muros de neón.",
    long: "Pilota una nave-paleta y rebota un núcleo de plasma para pulverizar muros de bloques cromáticos. Cada nivel reorganiza la grilla en patrones imposibles. ¿Hasta dónde llegará tu racha?",
    cat: "ARCADE",
    cover: "cover-bricks",
    color: "cyan",
  },
  {
    id: "caida",
    title: "CAÍDA",
    short: "Encaja las piezas antes de que el techo te aplaste.",
    long: "Piezas geométricas descienden desde la oscuridad. Rótalas, encástralas y limpia líneas para sobrevivir. La velocidad aumenta sin piedad cada 10 líneas.",
    cat: "PUZZLE",
    cover: "cover-tetro",
    color: "magenta",
  },
  {
    id: "serpentina",
    title: "SERPENTINA",
    short: "Crece sin morder tu propia cola.",
    long: "Una serpiente de luz recorre la grilla buscando núcleos magenta. Cada bocado la alarga y la hace más veloz. Un movimiento en falso y se devora a sí misma.",
    cat: "ARCADE",
    cover: "cover-snake",
    color: "green",
  },
  {
    id: "gloton",
    title: "GLOTÓN",
    short: "Devora puntos y escapa de los fantasmas.",
    long: "Un círculo glotón patrulla un laberinto coleccionando puntos luminosos. Cuatro espectros lo persiguen, pero cada cierto tiempo aparece una píldora que invierte los papeles.",
    cat: "ARCADE",
    cover: "cover-glot",
    color: "yellow",
  },
  {
    id: "invasores",
    title: "INVASORES",
    short: "Defiende el planeta de filas alienígenas.",
    long: "Olas de pixeles hostiles descienden formación tras formación. Mueve tu cañón en horizontal y abre fuego con precisión, antes de que toquen la superficie.",
    cat: "SHOOTER",
    cover: "cover-invaders",
    color: "green",
  },
  {
    id: "rocas",
    title: "ROCAS",
    short: "Pulveriza asteroides en gravedad cero.",
    long: "Tu nave triangular flota en vacío absoluto. Dispara y rota para dividir rocas en fragmentos cada vez más pequeños. Cuidado con los OVNIs en el horizonte.",
    cat: "SHOOTER",
    cover: "cover-rocas",
    color: "yellow",
  },
  {
    id: "ranaria",
    title: "RANARIA",
    short: "Cruza la autopista de pixeles.",
    long: "Salta entre carriles de coches a toda velocidad y troncos a la deriva en el río. Llega a los nenúfares antes de que se acabe el tiempo.",
    cat: "ARCADE",
    cover: "cover-rana",
    color: "green",
  },
  {
    id: "duelo-pixel",
    title: "DUELO PIXEL",
    short: "Dos paletas. Una pelota. Reflejos máximos.",
    long: "El duelo más puro: dos paletas verticales se enfrentan por rebotar una pelota luminosa. Modo solitario contra la CPU o partida local a dos jugadores.",
    cat: "VERSUS",
    cover: "cover-duelo",
    color: "cyan",
  },
  {
    id: "asteroids",
    title: "ASTEROIDS",
    short: "Pilota tu nave y pulveriza el campo de asteroides.",
    long: "Una nave solitaria flota en un espacio sin bordes: lo que sale por un lado reaparece por el otro. Rota, propulsa y dispara para partir rocas grandes en medianas y pequeñas, recoge el triple disparo y sobrevive con tres vidas.",
    cat: "SHOOTER",
    cover: "cover-asteroids",
    color: "cyan",
  },
  {
    id: "torre-neon",
    title: "TORRE NEÓN",
    short: "Apila piezas de neón y limpia líneas antes de tocar el techo.",
    long: "Ocho piezas de luz caen sobre una torre de 10 columnas; entre ellas, una tuerca hueca que no encaja en ningún manual. Rótalas, déjalas caer de golpe y completa líneas para subir de nivel. Cada 10 líneas la caída se acelera.",
    cat: "PUZZLE",
    cover: "cover-torre-neon",
    color: "cyan",
  },
  {
    id: "frogger",
    title: "FROGGER",
    short: "Cruza la carretera y el río sin convertirte en papilla.",
    long: "Guía a tu rana a través de una carretera repleta de coches y un río de troncos y tortugas flotantes. Llena las cinco bocas del otro lado para completar la ronda; cada nivel acelera el tráfico y acorta el tiempo. Tres vidas y mucho asfalto por delante.",
    cat: "ARCADE",
    cover: "cover-frogger",
    color: "green",
  },
  {
    id: "salto-orbital",
    title: "SALTO ORBITAL",
    short: "Salta de órbita en órbita y esquiva los asteroides.",
    long: "Tu sonda gira sin freno alrededor de una estrella. Con las flechas arriba y abajo saltas entre cuatro órbitas para esquivar asteroides y cazar esquirlas de luz: cuanto más cerca del centro, más valen.",
    cat: "ARCADE",
    cover: "cover-salto-orbital",
    color: "magenta",
  },
  {
    id: "furia-vial",
    title: "FURIA VIAL",
    short: "Adelanta, esquiva y reparte batazos desde tu moto.",
    long: "Acelera por una autopista de neón con rivales pegados a tu rueda trasera. Cada adelantamiento suma puntos, y cuando alguno se te empareja puedes sacar el bate y mandarlo contra el guardarraíl. Aguanta con tres vidas y no te quedes sin pista.",
    cat: "VERSUS",
    cover: "cover-furia-vial",
    color: "yellow",
  },
];

export const CATS = ["TODOS", "ARCADE", "PUZZLE", "SHOOTER", "VERSUS"] as const;
