// Auralis Neu v1.3.0 – Charakter-Aussehen + Waffen-Anpassung (reine Logik).
export type Verzauberung = 'keine'|'feuer'|'frost'|'blitz'|'gift'|'licht';
export interface Aussehen { haut:number; haar:number; frisur:'kurz'|'lang'|'zopf'|'dutt'|'glatze'; bart:'keiner'|'kurz'|'lang'; kleidung:number; hose:number; umhang:number; breite:number }
export interface WaffenAnpassung { griff:number; klinge:number; verzauberung:Verzauberung; stufe:number }
export interface CharakterAnpassung { aussehen:Aussehen; waffe:WaffenAnpassung }
export const STANDARD_ANPASSUNG: CharakterAnpassung = {
  aussehen:{haut:0xdfae86,haar:0x3a2a1c,frisur:'kurz',bart:'kurz',kleidung:0x37586e,hose:0x443a32,umhang:0x66282f,breite:1},
  waffe:{griff:0x4a3826,klinge:0xaeb8c0,verzauberung:'keine',stufe:0},
};
export const HAUT_OPTIONEN=[['Hell',0xe8c39a],['Warm',0xdfae86],['Gebräunt',0xc68f62],['Dunkel',0x8a5a3c],['Tief',0x5f3d28]] as const;
export const FARB_OPTIONEN=[['Stahlblau',0x37586e],['Waldgrün',0x3f5a3a],['Weinrot',0x66282f],['Anthrazit',0x33373d],['Sand',0x9a8464],['Violett',0x55406e],['Goldbraun',0x8a6238],['Schwarz',0x1e2024]] as const;
export const HAAR_OPTIONEN=[['Braun',0x3a2a1c],['Schwarz',0x17130f],['Blond',0xc9a86a],['Rot',0x8a3d24],['Grau',0x9a9a94],['Weiß',0xe8e2d4]] as const;
export const GRIFF_OPTIONEN=[['Leder braun',0x4a3826],['Schwarz',0x22201e],['Rot',0x7c2f2a],['Blau',0x2c425e],['Gold',0xa9873f]] as const;
export const KLINGE_OPTIONEN=[['Stahl',0xaeb8c0],['Dunkelstahl',0x565e66],['Bronze',0xb08a4f],['Silber',0xd8dee2],['Obsidian',0x2b2630]] as const;
export const VERZAUBERUNGEN:Record<Verzauberung,{label:string;farbe:number;schaden:number;kosten:number;material:string;anzahl:number}> = {
  keine:{label:'Keine',farbe:0x000000,schaden:0,kosten:0,material:'',anzahl:0},
  feuer:{label:'🔥 Feuer (+18% Schaden)',farbe:0xff6a22,schaden:.18,kosten:180,material:'schwefel',anzahl:3},
  frost:{label:'❄ Frost (+14%, verlangsamt Treffer)',farbe:0x7fd4ff,schaden:.14,kosten:160,material:'salz',anzahl:5},
  blitz:{label:'⚡ Blitz (+12%, schneller)',farbe:0xffe45e,schaden:.12,kosten:200,material:'kupfererz',anzahl:4},
  gift:{label:'☠ Gift (+22%)',farbe:0x7ee06a,schaden:.22,kosten:220,material:'spinnenseide',anzahl:3},
  licht:{label:'✨ Licht (+16%)',farbe:0xfff2b0,schaden:.16,kosten:240,material:'golderz',anzahl:2},
};
export const MAX_WAFFENSTUFE=5;
export function upgradeKosten(stufe:number){ return stufe>=MAX_WAFFENSTUFE?null:{gold:60+stufe*70,material:stufe<2?'eisenerz':stufe<4?'eisenbarren':'obsidian',anzahl:2+stufe}; }
export function waffenBonus(w:WaffenAnpassung){ return 1+w.stufe*.09+VERZAUBERUNGEN[w.verzauberung].schaden; }
const zahl=(v:unknown,f:number)=>typeof v==='number'&&Number.isFinite(v)?v:f;
export function anpassungLesen(raw:unknown):CharakterAnpassung{
  const d=structuredClone(STANDARD_ANPASSUNG); if(!raw||typeof raw!=='object')return d;
  const r=raw as any,a=r.aussehen??{},w=r.waffe??{};
  d.aussehen.haut=zahl(a.haut,d.aussehen.haut);d.aussehen.haar=zahl(a.haar,d.aussehen.haar);
  if(['kurz','lang','zopf','dutt','glatze'].includes(a.frisur))d.aussehen.frisur=a.frisur;
  if(['keiner','kurz','lang'].includes(a.bart))d.aussehen.bart=a.bart;
  d.aussehen.kleidung=zahl(a.kleidung,d.aussehen.kleidung);d.aussehen.hose=zahl(a.hose,d.aussehen.hose);d.aussehen.umhang=zahl(a.umhang,d.aussehen.umhang);
  d.aussehen.breite=Math.min(1.18,Math.max(.88,zahl(a.breite,1)));
  d.waffe.griff=zahl(w.griff,d.waffe.griff);d.waffe.klinge=zahl(w.klinge,d.waffe.klinge);
  if(w.verzauberung in VERZAUBERUNGEN)d.waffe.verzauberung=w.verzauberung;
  d.waffe.stufe=Math.min(MAX_WAFFENSTUFE,Math.max(0,Math.floor(zahl(w.stufe,0))));
  return d;
}
