// The 118 elements with their position in an 18-column periodic table.
// Rows 1–7 are periods; rows 9–10 hold the lanthanides and actinides (row 8 is a spacer).

export type ElementCategory =
  | "alkali" | "alkaline" | "transition" | "post-transition" | "metalloid"
  | "nonmetal" | "halogen" | "noble" | "lanthanide" | "actinide";

export interface ChemElement {
  n: number;
  symbol: string;
  name: string;
  cat: ElementCategory;
  row: number;
  col: number;
}

export const ELEMENT_CODE_LENGTH = 3;

const RAW =
  "H Hydrogen,He Helium,Li Lithium,Be Beryllium,B Boron,C Carbon,N Nitrogen,O Oxygen,F Fluorine,Ne Neon," +
  "Na Sodium,Mg Magnesium,Al Aluminium,Si Silicon,P Phosphorus,S Sulfur,Cl Chlorine,Ar Argon,K Potassium,Ca Calcium," +
  "Sc Scandium,Ti Titanium,V Vanadium,Cr Chromium,Mn Manganese,Fe Iron,Co Cobalt,Ni Nickel,Cu Copper,Zn Zinc," +
  "Ga Gallium,Ge Germanium,As Arsenic,Se Selenium,Br Bromine,Kr Krypton,Rb Rubidium,Sr Strontium,Y Yttrium,Zr Zirconium," +
  "Nb Niobium,Mo Molybdenum,Tc Technetium,Ru Ruthenium,Rh Rhodium,Pd Palladium,Ag Silver,Cd Cadmium,In Indium,Sn Tin," +
  "Sb Antimony,Te Tellurium,I Iodine,Xe Xenon,Cs Caesium,Ba Barium,La Lanthanum,Ce Cerium,Pr Praseodymium,Nd Neodymium," +
  "Pm Promethium,Sm Samarium,Eu Europium,Gd Gadolinium,Tb Terbium,Dy Dysprosium,Ho Holmium,Er Erbium,Tm Thulium,Yb Ytterbium," +
  "Lu Lutetium,Hf Hafnium,Ta Tantalum,W Tungsten,Re Rhenium,Os Osmium,Ir Iridium,Pt Platinum,Au Gold,Hg Mercury," +
  "Tl Thallium,Pb Lead,Bi Bismuth,Po Polonium,At Astatine,Rn Radon,Fr Francium,Ra Radium,Ac Actinium,Th Thorium," +
  "Pa Protactinium,U Uranium,Np Neptunium,Pu Plutonium,Am Americium,Cm Curium,Bk Berkelium,Cf Californium,Es Einsteinium,Fm Fermium," +
  "Md Mendelevium,No Nobelium,Lr Lawrencium,Rf Rutherfordium,Db Dubnium,Sg Seaborgium,Bh Bohrium,Hs Hassium,Mt Meitnerium,Ds Darmstadtium," +
  "Rg Roentgenium,Cn Copernicium,Nh Nihonium,Fl Flerovium,Mc Moscovium,Lv Livermorium,Ts Tennessine,Og Oganesson";

const SETS: [ElementCategory, number[]][] = [
  ["alkali", [3, 11, 19, 37, 55, 87]],
  ["alkaline", [4, 12, 20, 38, 56, 88]],
  ["nonmetal", [1, 6, 7, 8, 15, 16, 34]],
  ["halogen", [9, 17, 35, 53, 85, 117]],
  ["noble", [2, 10, 18, 36, 54, 86, 118]],
  ["metalloid", [5, 14, 32, 33, 51, 52, 84]],
  ["post-transition", [13, 31, 49, 50, 81, 82, 83, 113, 114, 115, 116]],
];

function category(n: number): ElementCategory {
  if (n >= 57 && n <= 71) return "lanthanide";
  if (n >= 89 && n <= 103) return "actinide";
  return SETS.find(([, ns]) => ns.includes(n))?.[0] ?? "transition";
}

function position(n: number): { row: number; col: number } {
  if (n === 1) return { row: 1, col: 1 };
  if (n === 2) return { row: 1, col: 18 };
  if (n <= 18) {
    const row = n <= 10 ? 2 : 3;
    const k = n - (row === 2 ? 3 : 11);
    return { row, col: k < 2 ? k + 1 : k + 11 };
  }
  if (n <= 54) {
    const row = n <= 36 ? 4 : 5;
    return { row, col: n - (row === 4 ? 19 : 37) + 1 };
  }
  const row = n <= 86 ? 6 : 7;
  const k = n - (row === 6 ? 55 : 87);
  if (k < 2) return { row, col: k + 1 };
  if (k <= 16) return { row: row === 6 ? 9 : 10, col: k + 1 }; // La–Lu, Ac–Lr
  return { row, col: k - 13 };
}

export const ELEMENTS: ChemElement[] = RAW.split(",").map((s, i) => {
  const [symbol, name] = s.split(" ");
  const n = i + 1;
  return { n, symbol, name, cat: category(n), ...position(n) };
});

export const elementBySymbol = (symbol: string) => ELEMENTS.find((e) => e.symbol === symbol);
