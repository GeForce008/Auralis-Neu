import { FARB_OPTIONEN, GRIFF_OPTIONEN, HAAR_OPTIONEN, HAUT_OPTIONEN, KLINGE_OPTIONEN, MAX_WAFFENSTUFE, VERZAUBERUNGEN, upgradeKosten, type CharakterAnpassung, type Verzauberung } from '../game/charakter';

export interface CharakterPanelInfo { gold:number; waffeName:string; beimSchmied:boolean; material:(id:string)=>number }
export class CharakterPanel {
  element:HTMLDivElement; open=false;
  constructor(private onChange:(a:CharakterAnpassung)=>void, private onUpgrade:()=>void, private onEnchant:(v:Verzauberung)=>void){
    this.element=document.createElement('div'); this.element.className='panel hidden';
    this.element.style.cssText='width:min(720px,96vw);max-height:92vh;overflow:auto;z-index:30';
  }
  show(a:CharakterAnpassung,info:CharakterPanelInfo){this.open=true;this.element.classList.remove('hidden');this.render(a,info)}
  hide(){this.open=false;this.element.classList.add('hidden')}
  private render(a:CharakterAnpassung,info:CharakterPanelInfo){
    const e=this.element; e.innerHTML='';
    const h=document.createElement('div');h.className='panel-kopf';
    h.innerHTML=`<div class="panel-title">🧍 Charakter & Waffe</div><span class="panel-taste">C schließt · 🪙 ${info.gold} Gold</span>`;e.appendChild(h);
    const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:18px';e.appendChild(grid);
    const left=document.createElement('div'),right=document.createElement('div');grid.append(left,right);
    const title=(p:HTMLElement,t:string)=>{const d=document.createElement('h3');d.textContent=t;d.style.cssText='color:#d8bc7a;margin:8px 0';p.appendChild(d)};
    const select=(p:HTMLElement,label:string,opts:readonly (readonly [string,number])[],val:number,set:(v:number)=>void)=>{
      const l=document.createElement('label');l.style.cssText='display:flex;justify-content:space-between;gap:10px;margin:7px 0;color:#ece3ce';
      l.innerHTML=`<span>${label}</span>`;const s=document.createElement('select');
      for(const [n,v] of opts){const o=document.createElement('option');o.textContent=n;o.value=String(v);o.selected=v===val;s.appendChild(o)}
      s.onchange=()=>{set(Number(s.value));this.onChange(a);this.render(a,info)};l.appendChild(s);p.appendChild(l)};
    const textSelect=(p:HTMLElement,label:string,opts:string[],val:string,set:(v:string)=>void)=>{
      const l=document.createElement('label');l.style.cssText='display:flex;justify-content:space-between;gap:10px;margin:7px 0;color:#ece3ce';
      l.innerHTML=`<span>${label}</span>`;const s=document.createElement('select');
      for(const n of opts){const o=document.createElement('option');o.textContent=n;o.value=n;o.selected=n===val;s.appendChild(o)}
      s.onchange=()=>{set(s.value);this.onChange(a);this.render(a,info)};l.appendChild(s);p.appendChild(l)};
    title(left,'Aussehen');
    select(left,'Haut',HAUT_OPTIONEN,a.aussehen.haut,v=>a.aussehen.haut=v);
    select(left,'Haarfarbe',HAAR_OPTIONEN,a.aussehen.haar,v=>a.aussehen.haar=v);
    textSelect(left,'Frisur',['kurz','lang','zopf','dutt','glatze'],a.aussehen.frisur,v=>a.aussehen.frisur=v as never);
    textSelect(left,'Bart',['keiner','kurz','lang'],a.aussehen.bart,v=>a.aussehen.bart=v as never);
    select(left,'Kleidung',FARB_OPTIONEN,a.aussehen.kleidung,v=>a.aussehen.kleidung=v);
    select(left,'Hose',FARB_OPTIONEN,a.aussehen.hose,v=>a.aussehen.hose=v);
    select(left,'Umhang',FARB_OPTIONEN,a.aussehen.umhang,v=>a.aussehen.umhang=v);
    const range=document.createElement('label');range.style.cssText='display:flex;justify-content:space-between;color:#ece3ce;margin:10px 0';
    range.innerHTML='<span>Körperbau</span>';const r=document.createElement('input');r.type='range';r.min='0.88';r.max='1.18';r.step='0.02';r.value=String(a.aussehen.breite);
    r.oninput=()=>{a.aussehen.breite=Number(r.value);this.onChange(a)};range.appendChild(r);left.appendChild(range);
    title(right,`${info.waffeName} +${a.waffe.stufe}`);
    select(right,'Griff',GRIFF_OPTIONEN,a.waffe.griff,v=>a.waffe.griff=v);
    select(right,'Klinge / Metall',KLINGE_OPTIONEN,a.waffe.klinge,v=>a.waffe.klinge=v);
    const p=document.createElement('p');p.style.cssText='color:#cfc4a8;line-height:1.45';
    p.textContent=info.beimSchmied?'Bram kann deine Waffe verbessern und verzaubern.':'Verbessern und Verzaubern geht beim Schmied Bram in Grauwacht (E bei ihm). Aussehen und Farben gehen überall.';
    right.appendChild(p);
    const kosten=upgradeKosten(a.waffe.stufe);
    const up=document.createElement('button');up.className='btn';up.style.cssText='width:100%;margin:6px 0';
    up.disabled=!info.beimSchmied||!kosten;
    up.textContent=kosten?`⬆ Waffe auf +${a.waffe.stufe+1} verbessern (+9% Schaden) · ${kosten.gold} Gold + ${kosten.anzahl}× ${kosten.material} (hast ${info.material(kosten.material)})`:'⭐ Waffe maximal verbessert (+5)';
    up.onclick=()=>this.onUpgrade();right.appendChild(up);
    for(const [id,v] of Object.entries(VERZAUBERUNGEN)){
      if(id==='keine')continue;const b=document.createElement('button');b.className='btn small';b.style.cssText='width:100%;margin:4px 0;text-align:left';
      b.disabled=!info.beimSchmied||a.waffe.verzauberung===id;
      b.textContent=`${v.label} · ${v.kosten} Gold + ${v.anzahl}× ${v.material} (hast ${info.material(v.material)})${a.waffe.verzauberung===id?' · aktiv':''}`;
      b.onclick=()=>this.onEnchant(id as Verzauberung);right.appendChild(b);
    }
    const close=document.createElement('button');close.className='btn big';close.textContent='Schließen (C)';close.style.cssText='width:100%;margin-top:14px';
    close.onclick=()=>this.hide();e.appendChild(close);
  }
}
