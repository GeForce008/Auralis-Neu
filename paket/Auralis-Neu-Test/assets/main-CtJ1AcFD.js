import{K as Un,R as Tn,b as Ln,M as N,P as Jn,e as Q,G as T,Q as ne,V as P,U as ee,X as te,m as Pn,Y as zn,C as se,S as ie,B as ae,a as re,c as wn,d as oe,u as bn,J as An,O as Hn,W as le,k as de,A as ye,f as pe,F as In,l as he,H as ue,p as ce,v as Fn,Z as me,T as fe,x as xe,i as ge,j as ze}from"./KTX2Loader-bsYfRdvp.js";import{buildGeometry as we,CATALOG as be,catalogStats as ke,textureSetsForTypes as ve}from"./catalog-CL63X0BK.js";const Me=1024*1024*1.33;class Se{ktx2;textures=new Map;materials=new Map;geometriesDisposed=0;texturesDisposed=0;base;constructor(n){this.base="./",this.ktx2=new Un,this.ktx2.setTranscoderPath(`${this.base}basis/`),this.ktx2.detectSupport(n)}async loadTexture(n,t){const s=this.textures.get(n);if(s)return s;const i=await this.ktx2.loadAsync(`${this.base}texturen/${n}`);return i.wrapS=Tn,i.wrapT=Tn,i.anisotropy=4,t&&(i.colorSpace=Ln),this.textures.set(n,i),i}async loadSets(n,t){const s=n.filter(o=>!this.materials.has(o));let i=0;for(const o of s){t?.(i,s.length,`Textur-Set „${o}“`);const[d,a,l]=await Promise.all([this.loadTexture(`${o}_diff.ktx2`,!0),this.loadTexture(`${o}_nor.ktx2`,!1),this.loadTexture(`${o}_rough.ktx2`,!1)]);this.materials.set(o,new N({map:d,normalMap:a,roughnessMap:l,roughness:1,metalness:0,vertexColors:!0})),i++,t?.(i,s.length,`Textur-Set „${o}“`)}this.materials.has("plain")||this.materials.set("plain",new N({roughness:.92,metalness:0,vertexColors:!0})),this.materials.has("emissive")||this.materials.set("emissive",new N({color:3351057,emissive:16758861,emissiveIntensity:1.7,roughness:.6,metalness:0,vertexColors:!0}))}material(n){const t=this.materials.get(n);if(!t)throw new Error(`Material nicht geladen: ${n} (loadSets vergessen?)`);return t}terrainMaterial(n){const t=`terrain:${n}`;let s=this.materials.get(t);if(!s){const i=this.textures.get(`${n}_diff.ktx2`),o=this.textures.get(`${n}_nor.ktx2`),d=this.textures.get(`${n}_rough.ktx2`);if(!i)throw new Error(`Terrain-Textur nicht geladen: ${n}`);s=new N({map:i,normalMap:o??null,roughnessMap:d??null,roughness:1,metalness:0}),this.materials.set(t,s)}return s}noteGeometryDisposed(n=1){this.geometriesDisposed+=n}disposeAll(){const n=this.textures.size,t=this.materials.size;for(const s of this.textures.values())s.dispose();for(const s of this.materials.values())s.dispose();return this.texturesDisposed+=n,this.textures.clear(),this.materials.clear(),{textures:n,materials:t}}stats(){return{textures:this.textures.size,materials:this.materials.size,geometriesDisposed:this.geometriesDisposed,texturesDisposed:this.texturesDisposed,vramEstimateMB:Math.round(this.textures.size*Me/(1024*1024)*10)/10}}}function en(e,n,t){let s=e*374761393+n*668265263+t*1442695041|0;return s=Math.imul(s^s>>>13,1274126177),((s^s>>>16)>>>0)/4294967295}function mn(e){return e*e*(3-2*e)}function Te(e,n,t){const s=Math.floor(e),i=Math.floor(n),o=e-s,d=n-i,a=en(s,i,t),l=en(s+1,i,t),y=en(s,i+1,t),h=en(s+1,i+1,t),x=mn(o),c=mn(d);return a+(l-a)*x+(y-a)*c+(a-l-y+h)*x*c}class $e{size;seed;heightScale;flatten;mesh=null;constructor(n){this.size=n.size,this.seed=n.terrain.seed,this.heightScale=n.terrain.heightScale,this.flatten=n.terrain.flatten??[]}heightAt(n,t){if(this.heightScale===0)return 0;let s=0,i=1,o=1/130,d=0;for(let l=0;l<4;l++)s+=Te(n*o+l*17.3,t*o-l*9.1,this.seed+l*101)*i,d+=i,i*=.5,o*=2.15;s=(s/d-.5)*2*this.heightScale;for(const l of this.flatten){const y=Math.hypot(n-l.x,t-l.z);if(y<l.r){const h=mn(Math.min(1,Math.max(0,(y-l.r*.55)/(l.r*.45))));s*=h}}const a=Math.max(Math.abs(n),Math.abs(t))/(this.size/2);return a>.82&&(s+=(a-.82)*this.heightScale*1.6),s}buildMesh(n){const t=this.size>160?128:64,s=new Jn(this.size,this.size,t,t);s.rotateX(-Math.PI/2);const i=s.attributes.position,o=s.attributes.uv,d=this.size/3.6;for(let l=0;l<i.count;l++){const y=i.getX(l),h=i.getZ(l);i.setY(l,this.heightAt(y,h)),o.setXY(l,o.getX(l)*d,o.getY(l)*d)}s.computeVertexNormals();const a=new Q(s,n);return a.receiveShadow=!0,a.name="terrain",this.mesh=a,a}dispose(){this.mesh?.geometry.dispose(),this.mesh=null}}const _=96,Be=320;class Ce{group=new T;cells=new Map;loader;objectCount=0;mergedMeshCount=0;constructor(n){this.loader=n,this.group.name="chunks"}build(n,t){this.dispose();const s=new Map,i=new Map,o=new ne,d=new te,a=new ee,l=new P,y=new P;for(const h of n.objects){const x=Math.floor((h.x+n.size/2)/_),c=Math.floor((h.z+n.size/2)/_),m=`${x},${c}`;s.has(m)||(s.set(m,new Map),i.set(m,new P(-n.size/2+(x+.5)*_,0,-n.size/2+(c+.5)*_)));const M=t.heightAt(h.x,h.z)+h.y;a.set(0,h.ry,0),d.setFromEuler(a),l.set(h.x,M,h.z),y.setScalar(h.s),o.compose(l,d,y);const I=s.get(m);for(const E of we(h.type)){const X=E.geometry.clone().applyMatrix4(o),nn=I.get(E.materialKey)??[];nn.push(X),I.set(E.materialKey,nn)}this.objectCount++}for(const[h,x]of s){const c={key:h,center:i.get(h),meshes:[],visible:!0};for(const[m,M]of x){const I=Pn(M,!1);for(const X of M)X.dispose();if(!I)throw new Error(`Merge fehlgeschlagen: Zelle ${h}, Material ${m}`);I.computeBoundingSphere();const E=new Q(I,this.loader.material(m));E.castShadow=m!=="emissive",E.receiveShadow=!0,E.name=`chunk-${h}-${m}`,c.meshes.push(E),this.group.add(E),this.mergedMeshCount++}this.cells.set(h,c)}}updateVisibility(n){const t=_*.72;for(const s of this.cells.values()){const o=Math.hypot(n.x-s.center.x,n.z-s.center.z)-t<=Be;if(o!==s.visible){s.visible=o;for(const d of s.meshes)d.visible=o}}}stats(){let n=0;for(const t of this.cells.values())t.visible&&n++;return{cells:this.cells.size,activeCells:n,mergedMeshes:this.mergedMeshCount,objects:this.objectCount}}dispose(){let n=0;for(const t of this.cells.values())for(const s of t.meshes)s.geometry.dispose(),this.group.remove(s),n++;n>0&&this.loader.noteGeometryDisposed(n),this.cells.clear(),this.objectCount=0,this.mergedMeshCount=0}}class Ee{colliders=[];halfSize;constructor(n){this.halfSize=n.size/2-1.2;for(const t of n.objects){const s=be[t.type];!s||s.footprint<=0||this.colliders.push({x:t.x,z:t.z,r:s.footprint*t.s,id:t.id})}}resolve(n,t){let s=!1;for(let a=0;a<2;a++)for(const l of this.colliders){const y=n.x-l.x,h=n.z-l.z,x=l.r+t,c=y*y+h*h;if(c<x*x){const m=Math.sqrt(c)||.001,M=x-m;n.x+=y/m*M,n.z+=h/m*M,s=!0}}const i=zn.clamp,o=i(n.x,-this.halfSize,this.halfSize),d=i(n.z,-this.halfSize,this.halfSize);return(o!==n.x||d!==n.z)&&(s=!0),n.x=o,n.z=d,s}portalNear(n,t,s=3.2){let i=null,o=s;for(const d of t){const a=Math.hypot(n.x-d.x,n.z-d.z);a<o&&(o=a,i=d)}return i}}const Le=new N({roughness:.9,metalness:0,vertexColors:!0});function ln(e,n){const t=new wn(n),s=e.attributes.position.count,i=new Float32Array(s*3);for(let o=0;o<s;o++)i[o*3]=t.r,i[o*3+1]=t.g,i[o*3+2]=t.b;return e.setAttribute("color",new oe(i,3)),e}function K(e,n,t,s,i=0,o=0,d=0,a=0,l=0,y=0){const h=new ae(e,n,t);return a&&h.rotateX(a),l&&h.rotateY(l),y&&h.rotateZ(y),h.translate(i,o,d),ln(h,s)}function g(e,n,t=0,s=0,i=0,o=1,d=1,a=1){const l=new ie(e,12,10);return l.scale(o,d,a),l.translate(t,s,i),ln(l,n)}function z(e,n,t,s,i=0,o=0,d=0,a=0,l=0,y=10){const h=new se(e,n,t,y);return a&&h.rotateX(a),l&&h.rotateZ(l),h.translate(i,o,d),ln(h,s)}function D(e,n,t,s=0,i=0,o=0,d=0,a=0){const l=new re(e,n,10);return d&&l.rotateX(d),a&&l.rotateZ(a),l.translate(s,i,o),ln(l,t)}function G(e){const n=Pn(e,!1);if(!n)throw new Error("Figuren-Geometrie konnte nicht gemergt werden");for(const s of e)s.dispose();const t=new Q(n,Le);return t.castShadow=!1,t}function Rn(e){const n=new T,t=new T;n.add(t);const s=[z(.26,.34,.78,e.shirt,0,1.18,0),g(.27,e.shirt,0,1.55,0,1.15,.62,.95),z(.35,.36,.16,4864038,0,.86,0),K(.16,.12,.06,13214247,0,.86,.35),g(.235,e.skin,0,1.86,0),g(.05,e.skin,0,1.83,.23),K(.72,1.15,.09,e.cloak,0,1.05,-.34,.13),K(.6,.18,.3,e.cloak,0,1.62,-.16,.2)];e.hood?(s.push(g(.28,e.cloak,0,1.92,-.05,1,1.05,1)),s.push(D(.2,.4,e.cloak,0,2.12,-.16,-.5))):s.push(g(.245,e.hair,0,1.93,-.045,1,.88,1)),t.add(G(s));function i(x,c,m){const M=new T;return M.position.set(x,c,0),M.add(G(m)),t.add(M),M}const o=i(-.16,.82,[z(.11,.09,.72,e.pants,0,-.36,0),K(.17,.11,.3,4008990,0,-.76,.06)]),d=i(.16,.82,[z(.11,.09,.72,e.pants,0,-.36,0),K(.17,.11,.3,4008990,0,-.76,.06)]),a=i(-.4,1.5,[z(.09,.075,.62,e.shirt,0,-.3,0),g(.085,e.skin,0,-.66,0)]),l=i(.4,1.5,[z(.09,.075,.62,e.shirt,0,-.3,0),g(.085,e.skin,0,-.66,0)]);let y=null;e.weapon&&(y=new T,y.position.set(0,-.66,.05),y.add(G([z(.03,.03,.24,4864038,0,.02,0),K(.24,.05,.07,13214247,0,.16,0),K(.045,.95,.11,13095130,0,.66,0),D(.055,.18,13095130,0,1.22,0)])),y.rotation.x=.5,l.add(y));const h=e.scale??1;return n.scale.setScalar(h),{group:n,legL:o,legR:d,armL:a,armR:l,body:t,weapon:y,phase:Math.random()*Math.PI*2}}function $n(e,n,t,s=-1){const i=t>.15;i&&(e.phase+=n*(4.2+t*1.15));const o=i?Math.min(.85,.35+t*.09):0,d=Math.sin(e.phase)*o;if(e.legL.rotation.x=d,e.legR.rotation.x=-d,e.armL.rotation.x=-d*.8,e.body.position.y=i?Math.abs(Math.cos(e.phase))*.07:0,e.body.rotation.z=i?Math.sin(e.phase)*.045:0,s>=0){const a=s,l=Math.sin(Math.min(1,a*1.6)*Math.PI*.5),y=Math.sin(Math.max(0,(a-.25)/.75)*Math.PI);e.armR.rotation.x=-2.4*l+2.9*y,e.armR.rotation.z=-.9*y,e.body.rotation.y=-.5*y}else e.armR.rotation.x=d*.8,e.armR.rotation.z=0,e.body.rotation.y=0}function Pe(){const e=new T,n=new T;return e.add(n),n.add(G([g(.42,5919564,0,.38,-.1,.85,.78,1.35),D(.24,.55,6642771,0,.42,.62,Math.PI/2+.25),g(.11,9075314,-.16,.68,.38,1,1,.4),g(.11,9075314,.16,.68,.38,1,1,.4),g(.045,11546672,-.13,.5,.55),g(.045,11546672,.13,.5,.55),g(.05,13208202,0,.34,.88),z(.035,.015,1,10125176,0,.3,-.95,Math.PI/2-.35),z(.06,.05,.3,4998719,-.24,.15,.32),z(.06,.05,.3,4998719,.24,.15,.32),z(.07,.05,.3,4998719,-.26,.15,-.42),z(.07,.05,.3,4998719,.26,.15,-.42)])),{group:e,body:n,phase:Math.random()*6}}function Ae(){const e=new T,n=new T;return e.add(n),n.add(G([g(.5,5001045,0,.72,-.1,.82,.85,1.45),g(.3,5659233,0,.95,.72),D(.17,.5,4408908,0,.86,1.08,Math.PI/2+.15),D(.1,.3,4408908,-.16,1.28,.62),D(.1,.3,4408908,.16,1.28,.62),g(.04,14042433,-.13,1,.95),g(.04,14042433,.13,1,.95),z(.07,.03,.85,4408908,0,.72,-.95,Math.PI/2-.5),z(.075,.06,.62,4408908,-.26,.31,.45),z(.075,.06,.62,4408908,.26,.31,.45),z(.075,.06,.62,4408908,-.26,.31,-.55),z(.075,.06,.62,4408908,.26,.31,-.55)])),{group:e,body:n,phase:Math.random()*6}}function He(){const e=new T,n=new T;return e.add(n),n.add(G([g(.55,15262420,0,.78,0,.95,.9,1.25),g(.42,15920351,0,1.05,-.2),g(.2,4866620,0,.92,.78,.85,.95,1.15),g(.13,15262420,0,1.12,.62),z(.06,.05,.55,4866620,-.28,.28,.38),z(.06,.05,.55,4866620,.28,.28,.38),z(.06,.05,.55,4866620,-.28,.28,-.42),z(.06,.05,.55,4866620,.28,.28,-.42)])),{group:e,body:n,phase:Math.random()*6}}function Ie(){const e=new T,n=new T;return e.add(n),n.add(G([g(.24,15788764,0,.34,0,.9,.95,1.15),g(.13,15788764,0,.58,.22),D(.06,.16,15246141,0,.56,.38,Math.PI/2),g(.07,12729147,0,.72,.2),D(.16,.34,14867142,0,.52,-.28,-.8),z(.02,.02,.22,15246141,-.09,.11,0),z(.02,.02,.22,15246141,.09,.11,0)])),{group:e,body:n,phase:Math.random()*6}}function Fe(e,n,t){t>.1&&(e.phase+=n*(6+t*2)),e.body.position.y=t>.1?Math.abs(Math.sin(e.phase))*.06:0,e.body.rotation.x=t>.1?Math.sin(e.phase)*.05:0}function Dn(e,n="#ffffff"){const t=document.createElement("canvas");t.width=384,t.height=96;const s=t.getContext("2d");let i=40;for(s.font=`bold ${i}px system-ui, sans-serif`;s.measureText(e).width>336&&i>20;)i-=2,s.font=`bold ${i}px system-ui, sans-serif`;const o=Math.min(372,s.measureText(e).width+36);s.fillStyle="rgba(10,12,16,0.55)";const d=(384-o)/2;s.beginPath(),s.roundRect(d,18,o,58,14),s.fill(),s.fillStyle=n,s.textAlign="center",s.textBaseline="middle",s.fillText(e,384/2,49);const a=new An(t);a.colorSpace=Ln;const l=new bn(new Hn({map:a,depthTest:!1,transparent:!0}));return l.scale.set(2.5,.625,1),l.renderOrder=10,l}class Re{sprite;canvas;tex;constructor(){this.canvas=document.createElement("canvas"),this.canvas.width=128,this.canvas.height=18,this.tex=new An(this.canvas),this.sprite=new bn(new Hn({map:this.tex,depthTest:!1,transparent:!0})),this.sprite.scale.set(1.25,.176,1),this.sprite.renderOrder=11,this.sprite.visible=!1,this.set(1)}set(n){const t=this.canvas.getContext("2d");t.clearRect(0,0,128,18),t.fillStyle="rgba(8,8,10,0.75)",t.fillRect(0,0,128,18),t.fillStyle=n>.45?"#5cb85c":n>.2?"#e8a33d":"#d64541",t.fillRect(2,2,Math.max(0,124*Math.min(1,n)),14),this.tex.needsUpdate=!0,this.sprite.visible=n<1&&n>0}dispose(){this.tex.dispose(),this.sprite.material.dispose()}}function Bn(e){e.traverse(n=>{if(n instanceof Q&&n.geometry.dispose(),n instanceof bn){const t=n.material;t.map?.dispose(),t.dispose()}})}const Cn=300,W=[],Kn=[];function De(e){Kn.push(e)}function pn(e,n){const t={time:new Date().toLocaleTimeString("de-DE"),level:e,text:n};W.push(t),W.length>Cn&&W.splice(0,W.length-Cn),window.__auralisLog=W;for(const s of Kn)s(t);e==="error"?console.error("[Auralis]",n):e==="warn"?console.warn("[Auralis]",n):console.log("[Auralis]",n)}const b={info:e=>pn("info",e),warn:e=>pn("warn",e),error:e=>pn("error",e)};function u(e,n,t,s=""){const i=document.createElement(e);return i.className=n,s&&(i.innerHTML=s),t.appendChild(i),i}class Ke{root;cb;hpFill;hpText;xpFill;levelText;goldText;coordsText;questBox;questTitle;questText;toasts;perfBox;logBox;logBody;dialogBox;dialogName;dialogText;invBox;invBody;adminBox;adminInfo;promptBox;menuBox;escBox;loadingBox;loadBar;loadText;errorBox;minimap;dialogOpen=!1;inventoryOpen=!1;adminOpen=!1;escOpen=!1;logOpen=!1;constructor(n,t){this.root=n,this.cb=t,this.build(),De(s=>{const i=document.createElement("div");for(i.className=`log-${s.level}`,i.textContent=`${s.time} ${s.text}`,this.logBody.appendChild(i);this.logBody.children.length>80;)this.logBody.firstChild?.remove();this.logBody.scrollTop=this.logBody.scrollHeight});for(const s of W){const i=document.createElement("div");i.className=`log-${s.level}`,i.textContent=`${s.time} ${s.text}`,this.logBody.appendChild(i)}}build(){const n=this.root,t=u("div","hud",n),s=u("div","bars",t),i=u("div","bar hp",s);this.hpFill=u("div","fill",i),this.hpText=u("span","bar-text",i,"100 / 100");const o=u("div","bar xp",s);this.xpFill=u("div","fill",o),this.levelText=u("span","bar-text",o,"Stufe 1");const d=u("div","hud-meta",t);this.goldText=u("span","gold",d,"🪙 0"),this.coordsText=u("span","coords",d,"0, 0"),this.questBox=u("div","quest-tracker",n),this.questTitle=u("div","quest-title",this.questBox,"Quest"),this.questText=u("div","quest-text",this.questBox,""),this.toasts=u("div","toasts",n);const a=u("div","right-stack",n);this.minimap=document.createElement("canvas"),this.minimap.width=148,this.minimap.height=148,this.minimap.className="minimap",a.appendChild(this.minimap),this.perfBox=u("div","perf",a,"PERF …"),this.promptBox=u("div","prompt hidden",n),u("div","crosshair",n,"·"),this.logBox=u("div","log-panel hidden",n),u("div","panel-title",this.logBox,"Debug-Log (L)"),this.logBody=u("div","log-body",this.logBox),this.dialogBox=u("div","dialog hidden",n),this.dialogName=u("div","dialog-name",this.dialogBox),this.dialogText=u("div","dialog-text",this.dialogBox);const l=u("button","btn",this.dialogBox,"Weiter (E)");l.onclick=()=>this.cb.onDialogClose(),this.invBox=u("div","panel inventory hidden",n),u("div","panel-title",this.invBox,"Inventar (I)"),this.invBody=u("div","inv-body",this.invBox),this.adminBox=u("div","panel admin hidden",n),u("div","panel-title",this.adminBox,"Admin (F1)"),this.adminInfo=u("div","admin-info",this.adminBox);const y=u("button","btn small",this.adminBox,"Fliegen an/aus (F)");y.onclick=()=>this.cb.onToggleFly(),u("div","admin-label",this.adminBox,"Teleport:");const h=[["Marktplatz",0,14],["Kirche",-30,-18],["Südtor",0,48],["Schmiede",26,14],["Keller-Portal",12,22],["Spawn",0,40]];for(const[E,X,nn]of h){const Zn=u("button","btn small",this.adminBox,E);Zn.onclick=()=>this.cb.onTeleport(E,X,nn)}this.menuBox=u("div","menu",n),u("div","menu-title",this.menuBox,"AURALIS"),u("div","menu-sub",this.menuBox,"Grauwacht · Stufe 1 – Vertical Slice");const x=u("button","btn big",this.menuBox,"▶ Spielen");x.onclick=()=>this.cb.onPlay();const c=u("a","btn big link",this.menuBox,"🛠 Editor öffnen");c.href="editor.html",u("div","controls",this.menuBox,`
      <b>Steuerung</b><br>
      WASD laufen · Maus ziehen Kamera · Rad Zoom<br>
      Shift Sprint · Leertaste Springen · Linksklick Schwertschlag<br>
      E Sprechen / Portal · Q Heiltrank · I Inventar<br>
      L Debug-Log · F1 Admin · ESC Menü`),this.escBox=u("div","menu hidden",n),u("div","menu-title small-title",this.escBox,"Pause");const m=u("button","btn big",this.escBox,"Weiter spielen");m.onclick=()=>this.cb.onResume();const M=u("button","btn big",this.escBox,"Hauptmenü");M.onclick=()=>this.cb.onMainMenu(),this.loadingBox=u("div","loading hidden",n),u("div","loading-title",this.loadingBox,"AURALIS lädt …");const I=u("div","load-track",this.loadingBox);this.loadBar=u("div","load-bar",I),this.loadText=u("div","load-text",this.loadingBox,""),this.errorBox=u("div","error-box hidden",n)}setStats(n,t,s,i,o,d){this.hpFill.style.width=`${Math.max(0,n/t*100)}%`,this.hpText.textContent=`${Math.ceil(n)} / ${t}`,this.xpFill.style.width=`${Math.min(100,s/i*100)}%`,this.levelText.textContent=`Stufe ${o} · ${s}/${i} XP`,this.goldText.textContent=`🪙 ${d}`}setCoords(n,t,s,i){this.coordsText.textContent=`${i} · ${n.toFixed(0)}, ${t.toFixed(0)}, ${s.toFixed(0)}`}setQuest(n,t){this.questTitle.textContent=n,this.questText.textContent=t,this.questBox.style.display=t?"":"none"}toast(n){const t=u("div","toast",this.toasts,n);for(window.setTimeout(()=>t.classList.add("fade"),4200),window.setTimeout(()=>t.remove(),5200);this.toasts.children.length>5;)this.toasts.firstChild?.remove()}setPerf(n){this.perfBox.innerHTML=n}setPrompt(n){n?(this.promptBox.textContent=n,this.promptBox.classList.remove("hidden")):this.promptBox.classList.add("hidden")}drawMinimap(n,t,s){const i=this.minimap.getContext("2d"),o=148,d=n/2,a=m=>(m+d)/n*o,l=m=>(m+d)/n*o;i.fillStyle="rgba(24,34,26,0.88)",i.fillRect(0,0,o,o),i.strokeStyle="rgba(255,255,255,0.25)",i.strokeRect(.5,.5,o-1,o-1);for(const m of s)i.fillStyle=m.color,i.beginPath(),i.arc(a(m.x),l(m.z),m.r??2.4,0,Math.PI*2),i.fill();const y=a(t.x),h=l(t.z),x=Math.sin(t.yaw),c=Math.cos(t.yaw);i.fillStyle="#ffd75e",i.beginPath(),i.moveTo(y+x*7,h+c*7),i.lineTo(y-c*4-x*4,h+x*4-c*4),i.lineTo(y+c*4-x*4,h-x*4-c*4),i.closePath(),i.fill(),i.fillStyle="rgba(255,255,255,0.8)",i.font="bold 11px system-ui",i.fillText("N",o/2-4,13)}showMenu(n){this.menuBox.classList.toggle("hidden",!n)}showEsc(n){this.escOpen=n,this.escBox.classList.toggle("hidden",!n)}toggleLog(){this.logOpen=!this.logOpen,this.logBox.classList.toggle("hidden",!this.logOpen)}showDialog(n,t){this.dialogOpen=!0,this.dialogName.textContent=n,this.dialogText.textContent=t,this.dialogBox.classList.remove("hidden")}hideDialog(){this.dialogOpen=!1,this.dialogBox.classList.add("hidden")}toggleInventory(n,t){this.inventoryOpen=!this.inventoryOpen,this.inventoryOpen&&(this.invBody.innerHTML=n.map(s=>`<div class="inv-row"><span>${s.name}</span><b>× ${s.count}</b><small>${s.hint}</small></div>`).join("")+`<div class="inv-row gold-row"><span>Gold</span><b>${t}</b><small></small></div>`),this.invBox.classList.toggle("hidden",!this.inventoryOpen)}toggleAdmin(n){this.adminOpen=!this.adminOpen,this.adminInfo.textContent=n,this.adminBox.classList.toggle("hidden",!this.adminOpen)}setAdminInfo(n){this.adminOpen&&(this.adminInfo.textContent=n)}showLoading(n,t){this.loadingBox.classList.remove("hidden"),this.loadText.textContent=n,this.loadBar.style.width=`${Math.round(t*100)}%`}hideLoading(){this.loadingBox.classList.add("hidden")}showError(n){this.errorBox.textContent=`⚠ Fehler: ${n}`,this.errorBox.classList.remove("hidden")}}class Ge{kind="local";handlers=[];tickHandlers=[];queue=[];timer=null;tick=0;sentCount=0;constructor(n=20){const t=1/n;this.timer=window.setInterval(()=>{this.tick++;const s=this.queue.splice(0);for(const i of s)for(const o of this.handlers)o({type:`${i.type}:ack`,payload:i.payload});for(const i of this.tickHandlers)i(this.tick,t)},t*1e3)}send(n){this.sentCount++,this.queue.push(n)}onMessage(n){this.handlers.push(n)}onTick(n){this.tickHandlers.push(n)}dispose(){this.timer!==null&&window.clearInterval(this.timer),this.timer=null}}const qe=`{
 "version": 1,
 "id": "grauwacht",
 "name": "Grauwacht",
 "size": 512,
 "spawn": {
  "x": 0,
  "z": 42,
  "yaw": 3.1416
 },
 "terrain": {
  "seed": 1337,
  "heightScale": 13,
  "texture": "grass",
  "flatten": [
   {
    "x": 0,
    "z": 0,
    "r": 86
   }
  ]
 },
 "objects": [
  {
   "id": "brunnen-1",
   "type": "brunnen",
   "x": 0,
   "y": 0,
   "z": 0,
   "ry": 0.0,
   "s": 1.0
  },
  {
   "id": "marktstand-1",
   "type": "marktstand",
   "x": -9,
   "y": 0,
   "z": -7,
   "ry": 0.91,
   "s": 1.0
  },
  {
   "id": "marktstand-2",
   "type": "marktstand",
   "x": 9,
   "y": 0,
   "z": -7,
   "ry": -0.91,
   "s": 1.0
  },
  {
   "id": "marktstand-3",
   "type": "marktstand",
   "x": -9,
   "y": 0,
   "z": 7,
   "ry": 2.232,
   "s": 1.0
  },
  {
   "id": "marktstand-4",
   "type": "marktstand",
   "x": 9,
   "y": 0,
   "z": 7,
   "ry": -2.232,
   "s": 1.0
  },
  {
   "id": "marktstand-5",
   "type": "marktstand",
   "x": 0,
   "y": 0,
   "z": -12,
   "ry": 0.0,
   "s": 1.0
  },
  {
   "id": "haus-1",
   "type": "haus",
   "x": -24,
   "y": 0,
   "z": -16,
   "ry": 0.983,
   "s": 1.08
  },
  {
   "id": "haus2-1",
   "type": "haus2",
   "x": -13,
   "y": 0,
   "z": -24,
   "ry": 0.496,
   "s": 1.07
  },
  {
   "id": "haus-2",
   "type": "haus",
   "x": 2,
   "y": 0,
   "z": -26,
   "ry": -0.077,
   "s": 1.06
  },
  {
   "id": "haus-3",
   "type": "haus",
   "x": 16,
   "y": 0,
   "z": -23,
   "ry": -0.608,
   "s": 1.04
  },
  {
   "id": "haus2-2",
   "type": "haus2",
   "x": 25,
   "y": 0,
   "z": -13,
   "ry": -1.091,
   "s": 0.97
  },
  {
   "id": "haus-4",
   "type": "haus",
   "x": 26,
   "y": 0,
   "z": 4,
   "ry": -1.723,
   "s": 1.03
  },
  {
   "id": "haus2-3",
   "type": "haus2",
   "x": -26,
   "y": 0,
   "z": 3,
   "ry": 1.686,
   "s": 0.97
  },
  {
   "id": "haus-5",
   "type": "haus",
   "x": -24,
   "y": 0,
   "z": 17,
   "ry": 2.187,
   "s": 1.06
  },
  {
   "id": "haus-6",
   "type": "haus",
   "x": -12,
   "y": 0,
   "z": 25,
   "ry": 2.694,
   "s": 1.05
  },
  {
   "id": "haus-7",
   "type": "haus",
   "x": 24,
   "y": 0,
   "z": 20,
   "ry": -2.266,
   "s": 1.0
  },
  {
   "id": "haus-8",
   "type": "haus",
   "x": -38,
   "y": 0,
   "z": -30,
   "ry": 0.903,
   "s": 1.07
  },
  {
   "id": "haus2-4",
   "type": "haus2",
   "x": 38,
   "y": 0,
   "z": -28,
   "ry": -0.936,
   "s": 1.04
  },
  {
   "id": "haus-9",
   "type": "haus",
   "x": -40,
   "y": 0,
   "z": 12,
   "ry": 1.862,
   "s": 1.04
  },
  {
   "id": "haus-10",
   "type": "haus",
   "x": 40,
   "y": 0,
   "z": 6,
   "ry": -1.72,
   "s": 0.99
  },
  {
   "id": "haus2-5",
   "type": "haus2",
   "x": -34,
   "y": 0,
   "z": 34,
   "ry": 2.356,
   "s": 1.08
  },
  {
   "id": "haus-11",
   "type": "haus",
   "x": 34,
   "y": 0,
   "z": 36,
   "ry": -2.385,
   "s": 1.03
  },
  {
   "id": "kirche-1",
   "type": "kirche",
   "x": -33,
   "y": 0,
   "z": -33,
   "ry": 0.785,
   "s": 1.0
  },
  {
   "id": "turm-1",
   "type": "turm",
   "x": 37,
   "y": 0,
   "z": -36,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "turm-2",
   "type": "turm",
   "x": -44,
   "y": 0,
   "z": 40,
   "ry": 0.6,
   "s": 1.0
  },
  {
   "id": "schmiede-1",
   "type": "schmiede",
   "x": 27,
   "y": 0,
   "z": 13,
   "ry": -2.02,
   "s": 1.0
  },
  {
   "id": "haus2-6",
   "type": "haus2",
   "x": 15,
   "y": 0,
   "z": 29,
   "ry": -2.664,
   "s": 1.0
  },
  {
   "id": "lampe-1",
   "type": "lampe",
   "x": 5.7,
   "y": 0,
   "z": 13.87,
   "ry": 0.39,
   "s": 1.0
  },
  {
   "id": "lampe-2",
   "type": "lampe",
   "x": 13.84,
   "y": 0,
   "z": 5.78,
   "ry": 1.175,
   "s": 1.0
  },
  {
   "id": "lampe-3",
   "type": "lampe",
   "x": 13.87,
   "y": 0,
   "z": -5.7,
   "ry": 1.961,
   "s": 1.0
  },
  {
   "id": "lampe-4",
   "type": "lampe",
   "x": 5.78,
   "y": 0,
   "z": -13.84,
   "ry": 2.746,
   "s": 1.0
  },
  {
   "id": "lampe-5",
   "type": "lampe",
   "x": -5.7,
   "y": 0,
   "z": -13.87,
   "ry": 3.532,
   "s": 1.0
  },
  {
   "id": "lampe-6",
   "type": "lampe",
   "x": -13.84,
   "y": 0,
   "z": -5.78,
   "ry": 4.317,
   "s": 1.0
  },
  {
   "id": "lampe-7",
   "type": "lampe",
   "x": -13.87,
   "y": 0,
   "z": 5.7,
   "ry": 5.102,
   "s": 1.0
  },
  {
   "id": "lampe-8",
   "type": "lampe",
   "x": -5.78,
   "y": 0,
   "z": 13.84,
   "ry": 5.888,
   "s": 1.0
  },
  {
   "id": "lampe-9",
   "type": "lampe",
   "x": 4.5,
   "y": 0,
   "z": 24,
   "ry": 0.0,
   "s": 1.0
  },
  {
   "id": "lampe-10",
   "type": "lampe",
   "x": -4.5,
   "y": 0,
   "z": 24,
   "ry": 0.0,
   "s": 1.0
  },
  {
   "id": "lampe-11",
   "type": "lampe",
   "x": 4.5,
   "y": 0,
   "z": 36,
   "ry": 0.0,
   "s": 1.0
  },
  {
   "id": "lampe-12",
   "type": "lampe",
   "x": -4.5,
   "y": 0,
   "z": 36,
   "ry": 0.0,
   "s": 1.0
  },
  {
   "id": "lampe-13",
   "type": "lampe",
   "x": 4.5,
   "y": 0,
   "z": 48,
   "ry": 0.0,
   "s": 1.0
  },
  {
   "id": "lampe-14",
   "type": "lampe",
   "x": -4.5,
   "y": 0,
   "z": 48,
   "ry": 0.0,
   "s": 1.0
  },
  {
   "id": "kiste-1",
   "type": "kiste",
   "x": 11,
   "y": 0,
   "z": 24,
   "ry": 1.16,
   "s": 1.0
  },
  {
   "id": "kiste-2",
   "type": "kiste",
   "x": 12.4,
   "y": 0,
   "z": 25.2,
   "ry": 2.309,
   "s": 1.0
  },
  {
   "id": "kiste-3",
   "type": "kiste",
   "x": -15,
   "y": 0,
   "z": -19,
   "ry": 0.782,
   "s": 1.0
  },
  {
   "id": "kiste-4",
   "type": "kiste",
   "x": 21,
   "y": 0,
   "z": -17,
   "ry": 0.592,
   "s": 1.0
  },
  {
   "id": "kiste-5",
   "type": "kiste",
   "x": -20,
   "y": 0,
   "z": 20,
   "ry": 1.0,
   "s": 1.0
  },
  {
   "id": "kiste-6",
   "type": "kiste",
   "x": 30,
   "y": 0,
   "z": 16,
   "ry": 1.357,
   "s": 1.0
  },
  {
   "id": "kiste-7",
   "type": "kiste",
   "x": 5,
   "y": 0,
   "z": -16,
   "ry": 0.506,
   "s": 1.0
  },
  {
   "id": "kiste-8",
   "type": "kiste",
   "x": -6,
   "y": 0,
   "z": 13,
   "ry": 1.456,
   "s": 1.0
  },
  {
   "id": "fass-1",
   "type": "fass",
   "x": 13,
   "y": 0,
   "z": 23.5,
   "ry": 0.291,
   "s": 1.0
  },
  {
   "id": "fass-2",
   "type": "fass",
   "x": -16,
   "y": 0,
   "z": -18,
   "ry": 2.462,
   "s": 1.0
  },
  {
   "id": "fass-3",
   "type": "fass",
   "x": 22,
   "y": 0,
   "z": -16,
   "ry": 1.573,
   "s": 1.0
  },
  {
   "id": "fass-4",
   "type": "fass",
   "x": -21,
   "y": 0,
   "z": 21,
   "ry": 2.13,
   "s": 1.0
  },
  {
   "id": "fass-5",
   "type": "fass",
   "x": 6,
   "y": 0,
   "z": -15.5,
   "ry": 2.569,
   "s": 1.0
  },
  {
   "id": "fass-6",
   "type": "fass",
   "x": 29,
   "y": 0,
   "z": 10,
   "ry": 1.676,
   "s": 1.0
  },
  {
   "id": "zaun-1",
   "type": "zaun",
   "x": -38.0,
   "y": 0,
   "z": 26,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "zaun-2",
   "type": "zaun",
   "x": -33.9,
   "y": 0,
   "z": 26,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "zaun-3",
   "type": "zaun",
   "x": -29.8,
   "y": 0,
   "z": 26,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "zaun-4",
   "type": "zaun",
   "x": -25.7,
   "y": 0,
   "z": 26,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "zaun-5",
   "type": "zaun",
   "x": 36,
   "y": 0,
   "z": 22.0,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "zaun-6",
   "type": "zaun",
   "x": 36,
   "y": 0,
   "z": 26.1,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "zaun-7",
   "type": "zaun",
   "x": 36,
   "y": 0,
   "z": 30.2,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-1",
   "type": "mauer",
   "x": -51.6,
   "y": 0,
   "z": 56,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-2",
   "type": "mauer",
   "x": -43.0,
   "y": 0,
   "z": 56,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-3",
   "type": "mauer",
   "x": -34.4,
   "y": 0,
   "z": 56,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-4",
   "type": "mauer",
   "x": -25.8,
   "y": 0,
   "z": 56,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-5",
   "type": "mauer",
   "x": -17.2,
   "y": 0,
   "z": 56,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-6",
   "type": "mauer",
   "x": -8.6,
   "y": 0,
   "z": 56,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-7",
   "type": "mauer",
   "x": 8.6,
   "y": 0,
   "z": 56,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-8",
   "type": "mauer",
   "x": 17.2,
   "y": 0,
   "z": 56,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-9",
   "type": "mauer",
   "x": 25.8,
   "y": 0,
   "z": 56,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-10",
   "type": "mauer",
   "x": 34.4,
   "y": 0,
   "z": 56,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-11",
   "type": "mauer",
   "x": 43.0,
   "y": 0,
   "z": 56,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-12",
   "type": "mauer",
   "x": 51.6,
   "y": 0,
   "z": 56,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-13",
   "type": "mauer",
   "x": -51.6,
   "y": 0,
   "z": -56,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-14",
   "type": "mauer",
   "x": -43.0,
   "y": 0,
   "z": -56,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-15",
   "type": "mauer",
   "x": -34.4,
   "y": 0,
   "z": -56,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-16",
   "type": "mauer",
   "x": -25.8,
   "y": 0,
   "z": -56,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-17",
   "type": "mauer",
   "x": -17.2,
   "y": 0,
   "z": -56,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-18",
   "type": "mauer",
   "x": -8.6,
   "y": 0,
   "z": -56,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-19",
   "type": "mauer",
   "x": 8.6,
   "y": 0,
   "z": -56,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-20",
   "type": "mauer",
   "x": 17.2,
   "y": 0,
   "z": -56,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-21",
   "type": "mauer",
   "x": 25.8,
   "y": 0,
   "z": -56,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-22",
   "type": "mauer",
   "x": 34.4,
   "y": 0,
   "z": -56,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-23",
   "type": "mauer",
   "x": 43.0,
   "y": 0,
   "z": -56,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-24",
   "type": "mauer",
   "x": 51.6,
   "y": 0,
   "z": -56,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-25",
   "type": "mauer",
   "x": 56,
   "y": 0,
   "z": -51.6,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-26",
   "type": "mauer",
   "x": 56,
   "y": 0,
   "z": -43.0,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-27",
   "type": "mauer",
   "x": 56,
   "y": 0,
   "z": -34.4,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-28",
   "type": "mauer",
   "x": 56,
   "y": 0,
   "z": -25.8,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-29",
   "type": "mauer",
   "x": 56,
   "y": 0,
   "z": -17.2,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-30",
   "type": "mauer",
   "x": 56,
   "y": 0,
   "z": -8.6,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-31",
   "type": "mauer",
   "x": 56,
   "y": 0,
   "z": 0.0,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-32",
   "type": "mauer",
   "x": 56,
   "y": 0,
   "z": 8.6,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-33",
   "type": "mauer",
   "x": 56,
   "y": 0,
   "z": 17.2,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-34",
   "type": "mauer",
   "x": 56,
   "y": 0,
   "z": 25.8,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-35",
   "type": "mauer",
   "x": 56,
   "y": 0,
   "z": 34.4,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-36",
   "type": "mauer",
   "x": 56,
   "y": 0,
   "z": 43.0,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-37",
   "type": "mauer",
   "x": 56,
   "y": 0,
   "z": 51.6,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-38",
   "type": "mauer",
   "x": -56,
   "y": 0,
   "z": -51.6,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-39",
   "type": "mauer",
   "x": -56,
   "y": 0,
   "z": -43.0,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-40",
   "type": "mauer",
   "x": -56,
   "y": 0,
   "z": -34.4,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-41",
   "type": "mauer",
   "x": -56,
   "y": 0,
   "z": -25.8,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-42",
   "type": "mauer",
   "x": -56,
   "y": 0,
   "z": -17.2,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-43",
   "type": "mauer",
   "x": -56,
   "y": 0,
   "z": -8.6,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-44",
   "type": "mauer",
   "x": -56,
   "y": 0,
   "z": 0.0,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-45",
   "type": "mauer",
   "x": -56,
   "y": 0,
   "z": 8.6,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-46",
   "type": "mauer",
   "x": -56,
   "y": 0,
   "z": 17.2,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-47",
   "type": "mauer",
   "x": -56,
   "y": 0,
   "z": 25.8,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-48",
   "type": "mauer",
   "x": -56,
   "y": 0,
   "z": 34.4,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-49",
   "type": "mauer",
   "x": -56,
   "y": 0,
   "z": 43.0,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-50",
   "type": "mauer",
   "x": -56,
   "y": 0,
   "z": 51.6,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "tor-1",
   "type": "tor",
   "x": 0,
   "y": 0,
   "z": 56,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "tor-2",
   "type": "tor",
   "x": 0,
   "y": 0,
   "z": -56,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "turm-3",
   "type": "turm",
   "x": 56,
   "y": 0,
   "z": 56,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "turm-4",
   "type": "turm",
   "x": -56,
   "y": 0,
   "z": -56,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "baum-1",
   "type": "baum",
   "x": 221.37,
   "y": 0,
   "z": 153.95,
   "ry": 1.519,
   "s": 1.01
  },
  {
   "id": "fels-1",
   "type": "fels",
   "x": -136.27,
   "y": 0,
   "z": 89.47,
   "ry": 2.985,
   "s": 1.39
  },
  {
   "id": "kiefer-1",
   "type": "kiefer",
   "x": -191.62,
   "y": 0,
   "z": -138.63,
   "ry": 3.895,
   "s": 0.83
  },
  {
   "id": "kiefer-2",
   "type": "kiefer",
   "x": -108.36,
   "y": 0,
   "z": 132.24,
   "ry": 2.396,
   "s": 0.9
  },
  {
   "id": "kiefer-3",
   "type": "kiefer",
   "x": -71.26,
   "y": 0,
   "z": 136.2,
   "ry": 1.061,
   "s": 1.05
  },
  {
   "id": "baum-2",
   "type": "baum",
   "x": -162.45,
   "y": 0,
   "z": -138.86,
   "ry": 3.559,
   "s": 1.31
  },
  {
   "id": "baum-3",
   "type": "baum",
   "x": 221.79,
   "y": 0,
   "z": -184.55,
   "ry": 4.21,
   "s": 0.96
  },
  {
   "id": "kiefer-4",
   "type": "kiefer",
   "x": -52.68,
   "y": 0,
   "z": -105.43,
   "ry": 4.062,
   "s": 1.0
  },
  {
   "id": "baum-4",
   "type": "baum",
   "x": -173.8,
   "y": 0,
   "z": 174.26,
   "ry": 3.01,
   "s": 1.25
  },
  {
   "id": "baum-5",
   "type": "baum",
   "x": -100.09,
   "y": 0,
   "z": 42.31,
   "ry": 4.982,
   "s": 0.95
  },
  {
   "id": "baum-6",
   "type": "baum",
   "x": -128.23,
   "y": 0,
   "z": -26.64,
   "ry": 5.359,
   "s": 1.04
  },
  {
   "id": "kiefer-5",
   "type": "kiefer",
   "x": 115.71,
   "y": 0,
   "z": 24.57,
   "ry": 1.161,
   "s": 1.07
  },
  {
   "id": "baum-7",
   "type": "baum",
   "x": -105.81,
   "y": 0,
   "z": 134.97,
   "ry": 1.886,
   "s": 1.16
  },
  {
   "id": "baum-8",
   "type": "baum",
   "x": -85.31,
   "y": 0,
   "z": 114.03,
   "ry": 0.744,
   "s": 1.09
  },
  {
   "id": "kiefer-6",
   "type": "kiefer",
   "x": -131.61,
   "y": 0,
   "z": -90.39,
   "ry": 1.991,
   "s": 1.03
  },
  {
   "id": "baum-9",
   "type": "baum",
   "x": 147.33,
   "y": 0,
   "z": -158.34,
   "ry": 0.462,
   "s": 1.32
  },
  {
   "id": "kiefer-7",
   "type": "kiefer",
   "x": 216.5,
   "y": 0,
   "z": 152.62,
   "ry": 2.731,
   "s": 0.96
  },
  {
   "id": "kiefer-8",
   "type": "kiefer",
   "x": 107.16,
   "y": 0,
   "z": 200.17,
   "ry": 1.466,
   "s": 1.03
  },
  {
   "id": "kiefer-9",
   "type": "kiefer",
   "x": -90.54,
   "y": 0,
   "z": -78.64,
   "ry": 5.608,
   "s": 1.17
  },
  {
   "id": "kiefer-10",
   "type": "kiefer",
   "x": -194.07,
   "y": 0,
   "z": 1.52,
   "ry": 3.491,
   "s": 1.19
  },
  {
   "id": "kiefer-11",
   "type": "kiefer",
   "x": -189.82,
   "y": 0,
   "z": -89.69,
   "ry": 1.055,
   "s": 1.18
  },
  {
   "id": "kiefer-12",
   "type": "kiefer",
   "x": -155.57,
   "y": 0,
   "z": -226.54,
   "ry": 3.129,
   "s": 1.21
  },
  {
   "id": "kiefer-13",
   "type": "kiefer",
   "x": -228.35,
   "y": 0,
   "z": 174.78,
   "ry": 0.784,
   "s": 1.33
  },
  {
   "id": "kiefer-14",
   "type": "kiefer",
   "x": -49.37,
   "y": 0,
   "z": 141.93,
   "ry": 5.728,
   "s": 1.43
  },
  {
   "id": "baum-10",
   "type": "baum",
   "x": 175.55,
   "y": 0,
   "z": 79.52,
   "ry": 5.144,
   "s": 1.19
  },
  {
   "id": "baum-11",
   "type": "baum",
   "x": -125.96,
   "y": 0,
   "z": 1.98,
   "ry": 1.039,
   "s": 1.16
  },
  {
   "id": "baum-12",
   "type": "baum",
   "x": -125.9,
   "y": 0,
   "z": 25.76,
   "ry": 2.074,
   "s": 1.3
  },
  {
   "id": "baum-13",
   "type": "baum",
   "x": -196.99,
   "y": 0,
   "z": 18.17,
   "ry": 5.016,
   "s": 0.83
  },
  {
   "id": "baum-14",
   "type": "baum",
   "x": 90.45,
   "y": 0,
   "z": 202.16,
   "ry": 1.591,
   "s": 0.82
  },
  {
   "id": "baum-15",
   "type": "baum",
   "x": -173.66,
   "y": 0,
   "z": -34.01,
   "ry": 1.951,
   "s": 0.93
  },
  {
   "id": "kiefer-15",
   "type": "kiefer",
   "x": -144.96,
   "y": 0,
   "z": 221.51,
   "ry": 1.835,
   "s": 1.01
  },
  {
   "id": "kiefer-16",
   "type": "kiefer",
   "x": 204.59,
   "y": 0,
   "z": -99.79,
   "ry": 4.032,
   "s": 1.32
  },
  {
   "id": "fels-2",
   "type": "fels",
   "x": 197.06,
   "y": 0,
   "z": -215.32,
   "ry": 3.737,
   "s": 1.3
  },
  {
   "id": "kiefer-17",
   "type": "kiefer",
   "x": -157.18,
   "y": 0,
   "z": 128.89,
   "ry": 0.299,
   "s": 0.85
  },
  {
   "id": "kiefer-18",
   "type": "kiefer",
   "x": 54.52,
   "y": 0,
   "z": -185.65,
   "ry": 0.029,
   "s": 0.91
  },
  {
   "id": "kiefer-19",
   "type": "kiefer",
   "x": 39.37,
   "y": 0,
   "z": 119.54,
   "ry": 4.406,
   "s": 1.22
  },
  {
   "id": "baum-16",
   "type": "baum",
   "x": -115.21,
   "y": 0,
   "z": 24.57,
   "ry": 2.281,
   "s": 1.44
  },
  {
   "id": "baum-17",
   "type": "baum",
   "x": -196.92,
   "y": 0,
   "z": -168.56,
   "ry": 5.099,
   "s": 0.91
  },
  {
   "id": "fels-3",
   "type": "fels",
   "x": 212.54,
   "y": 0,
   "z": -86.38,
   "ry": 2.207,
   "s": 1.31
  },
  {
   "id": "baum-18",
   "type": "baum",
   "x": -142.65,
   "y": 0,
   "z": -209.44,
   "ry": 0.801,
   "s": 1.14
  },
  {
   "id": "baum-19",
   "type": "baum",
   "x": 40.4,
   "y": 0,
   "z": -234.72,
   "ry": 3.717,
   "s": 1.14
  },
  {
   "id": "fels-4",
   "type": "fels",
   "x": 228.72,
   "y": 0,
   "z": 82.65,
   "ry": 2.037,
   "s": 1.08
  },
  {
   "id": "baum-20",
   "type": "baum",
   "x": -99.88,
   "y": 0,
   "z": -43.94,
   "ry": 1.111,
   "s": 0.99
  },
  {
   "id": "baum-21",
   "type": "baum",
   "x": 13.45,
   "y": 0,
   "z": -198.16,
   "ry": 1.073,
   "s": 1.26
  },
  {
   "id": "fels-5",
   "type": "fels",
   "x": -86.05,
   "y": 0,
   "z": -194.36,
   "ry": 0.077,
   "s": 1.33
  },
  {
   "id": "baum-22",
   "type": "baum",
   "x": 130.75,
   "y": 0,
   "z": 202.57,
   "ry": 1.992,
   "s": 1.37
  },
  {
   "id": "baum-23",
   "type": "baum",
   "x": -98.09,
   "y": 0,
   "z": 166.13,
   "ry": 5.31,
   "s": 1.41
  },
  {
   "id": "kiefer-20",
   "type": "kiefer",
   "x": 210.76,
   "y": 0,
   "z": -88.06,
   "ry": 3.76,
   "s": 1.06
  },
  {
   "id": "baum-24",
   "type": "baum",
   "x": -88.91,
   "y": 0,
   "z": -147.0,
   "ry": 1.094,
   "s": 0.84
  },
  {
   "id": "fels-6",
   "type": "fels",
   "x": 95.48,
   "y": 0,
   "z": 202.75,
   "ry": 2.267,
   "s": 1.38
  },
  {
   "id": "baum-25",
   "type": "baum",
   "x": -202.19,
   "y": 0,
   "z": 120.58,
   "ry": 0.301,
   "s": 1.26
  },
  {
   "id": "baum-26",
   "type": "baum",
   "x": 118.28,
   "y": 0,
   "z": -14.63,
   "ry": 5.197,
   "s": 1.14
  },
  {
   "id": "baum-27",
   "type": "baum",
   "x": 102.96,
   "y": 0,
   "z": -142.4,
   "ry": 3.504,
   "s": 0.97
  },
  {
   "id": "baum-28",
   "type": "baum",
   "x": -229.35,
   "y": 0,
   "z": 232.33,
   "ry": 0.489,
   "s": 1.32
  },
  {
   "id": "baum-29",
   "type": "baum",
   "x": 93.55,
   "y": 0,
   "z": 39.51,
   "ry": 3.188,
   "s": 1.22
  },
  {
   "id": "baum-30",
   "type": "baum",
   "x": 202.24,
   "y": 0,
   "z": 178.0,
   "ry": 5.816,
   "s": 1.15
  },
  {
   "id": "baum-31",
   "type": "baum",
   "x": 21.54,
   "y": 0,
   "z": 157.55,
   "ry": 2.095,
   "s": 1.3
  },
  {
   "id": "baum-32",
   "type": "baum",
   "x": -107.91,
   "y": 0,
   "z": -221.03,
   "ry": 4.452,
   "s": 1.02
  },
  {
   "id": "baum-33",
   "type": "baum",
   "x": 215.61,
   "y": 0,
   "z": 29.38,
   "ry": 5.58,
   "s": 1.45
  },
  {
   "id": "baum-34",
   "type": "baum",
   "x": 167.37,
   "y": 0,
   "z": -183.2,
   "ry": 2.376,
   "s": 0.88
  },
  {
   "id": "fels-7",
   "type": "fels",
   "x": 118.51,
   "y": 0,
   "z": 138.35,
   "ry": 5.517,
   "s": 1.04
  },
  {
   "id": "baum-35",
   "type": "baum",
   "x": -124.85,
   "y": 0,
   "z": 80.88,
   "ry": 4.717,
   "s": 0.83
  },
  {
   "id": "baum-36",
   "type": "baum",
   "x": -18,
   "y": 0,
   "z": -8,
   "ry": 2.514,
   "s": 0.95
  },
  {
   "id": "baum-37",
   "type": "baum",
   "x": 19,
   "y": 0,
   "z": 9,
   "ry": 0.389,
   "s": 0.95
  },
  {
   "id": "baum-38",
   "type": "baum",
   "x": -17,
   "y": 0,
   "z": 12,
   "ry": 0.284,
   "s": 0.95
  },
  {
   "id": "baum-39",
   "type": "baum",
   "x": 12,
   "y": 0,
   "z": -19,
   "ry": 2.574,
   "s": 0.95
  }
 ],
 "npcs": [
  {
   "id": "npc-buergermeisterin",
   "kind": "questgeber",
   "name": "Bürgermeisterin Elna",
   "x": 3.5,
   "z": -4.5,
   "ry": 2.6,
   "level": 5,
   "patrol": 0
  },
  {
   "id": "npc-haendler",
   "kind": "haendler",
   "name": "Händler Tammo",
   "x": 9,
   "z": -4.6,
   "ry": 3.14,
   "level": 3,
   "patrol": 0
  },
  {
   "id": "npc-schmied",
   "kind": "haendler",
   "name": "Schmied Bram",
   "x": 24.5,
   "z": 15.5,
   "ry": -2.2,
   "level": 4,
   "patrol": 2.5
  },
  {
   "id": "npc-wache-tor",
   "kind": "wache",
   "name": "Wache Joren",
   "x": 3.2,
   "z": 52,
   "ry": 0,
   "level": 6,
   "patrol": 5
  },
  {
   "id": "npc-wache-platz",
   "kind": "wache",
   "name": "Wache Sella",
   "x": -6,
   "z": 10,
   "ry": 1.2,
   "level": 6,
   "patrol": 9
  },
  {
   "id": "npc-wirtin",
   "kind": "haendler",
   "name": "Wirtin Marla",
   "x": 17.5,
   "z": 25,
   "ry": -2.6,
   "level": 3,
   "patrol": 1.5
  },
  {
   "id": "tier-schaf-1",
   "kind": "tier",
   "name": "Schaf",
   "x": -42,
   "z": 20,
   "ry": 1,
   "level": 1,
   "patrol": 7
  },
  {
   "id": "tier-schaf-2",
   "kind": "tier",
   "name": "Schaf",
   "x": -39,
   "z": 23,
   "ry": 2,
   "level": 1,
   "patrol": 7
  },
  {
   "id": "tier-huhn-1",
   "kind": "tier",
   "name": "Huhn",
   "x": -20,
   "z": 14,
   "ry": 0,
   "level": 1,
   "patrol": 5
  },
  {
   "id": "tier-huhn-2",
   "kind": "tier",
   "name": "Huhn",
   "x": 18,
   "z": -12,
   "ry": 3,
   "level": 1,
   "patrol": 5
  },
  {
   "id": "gegner-wolf-1",
   "kind": "gegner",
   "name": "Waldwolf",
   "x": 95,
   "z": -80,
   "ry": 0,
   "level": 2,
   "patrol": 14
  },
  {
   "id": "gegner-wolf-2",
   "kind": "gegner",
   "name": "Waldwolf",
   "x": -110,
   "z": 70,
   "ry": 0,
   "level": 2,
   "patrol": 14
  }
 ],
 "portals": [
  {
   "id": "keller-portal",
   "x": 11.5,
   "z": 24.5,
   "ry": -2.65,
   "label": "Keller der Taverne",
   "toMap": "keller",
   "toPortal": "eingang"
  }
 ]
}`,Oe=`{
 "version": 1,
 "id": "keller",
 "name": "Keller der Taverne",
 "size": 96,
 "spawn": {
  "x": 0,
  "z": 16,
  "yaw": 3.1416
 },
 "terrain": {
  "seed": 7,
  "heightScale": 0,
  "texture": "stone"
 },
 "objects": [
  {
   "id": "mauer-1",
   "type": "mauer",
   "x": -17.2,
   "y": 0,
   "z": 21,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-2",
   "type": "mauer",
   "x": -8.6,
   "y": 0,
   "z": 21,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-3",
   "type": "mauer",
   "x": 0.0,
   "y": 0,
   "z": 21,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-4",
   "type": "mauer",
   "x": 8.6,
   "y": 0,
   "z": 21,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-5",
   "type": "mauer",
   "x": 17.2,
   "y": 0,
   "z": 21,
   "ry": 3.142,
   "s": 1.0
  },
  {
   "id": "mauer-6",
   "type": "mauer",
   "x": -17.2,
   "y": 0,
   "z": -21,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-7",
   "type": "mauer",
   "x": -8.6,
   "y": 0,
   "z": -21,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-8",
   "type": "mauer",
   "x": 0.0,
   "y": 0,
   "z": -21,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-9",
   "type": "mauer",
   "x": 8.6,
   "y": 0,
   "z": -21,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-10",
   "type": "mauer",
   "x": 17.2,
   "y": 0,
   "z": -21,
   "ry": 0,
   "s": 1.0
  },
  {
   "id": "mauer-11",
   "type": "mauer",
   "x": 21,
   "y": 0,
   "z": -17.2,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-12",
   "type": "mauer",
   "x": 21,
   "y": 0,
   "z": -8.6,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-13",
   "type": "mauer",
   "x": 21,
   "y": 0,
   "z": 0.0,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-14",
   "type": "mauer",
   "x": 21,
   "y": 0,
   "z": 8.6,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-15",
   "type": "mauer",
   "x": 21,
   "y": 0,
   "z": 17.2,
   "ry": 1.571,
   "s": 1.0
  },
  {
   "id": "mauer-16",
   "type": "mauer",
   "x": -21,
   "y": 0,
   "z": -17.2,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-17",
   "type": "mauer",
   "x": -21,
   "y": 0,
   "z": -8.6,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-18",
   "type": "mauer",
   "x": -21,
   "y": 0,
   "z": 0.0,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-19",
   "type": "mauer",
   "x": -21,
   "y": 0,
   "z": 8.6,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "mauer-20",
   "type": "mauer",
   "x": -21,
   "y": 0,
   "z": 17.2,
   "ry": -1.571,
   "s": 1.0
  },
  {
   "id": "kiste-1",
   "type": "kiste",
   "x": -14,
   "y": 0,
   "z": -14,
   "ry": 0.131,
   "s": 0.99
  },
  {
   "id": "kiste-2",
   "type": "kiste",
   "x": -12.6,
   "y": 0,
   "z": -14.2,
   "ry": 1.3,
   "s": 1.23
  },
  {
   "id": "kiste-3",
   "type": "kiste",
   "x": -13.4,
   "y": 0,
   "z": -12.7,
   "ry": 2.901,
   "s": 1.06
  },
  {
   "id": "kiste-4",
   "type": "kiste",
   "x": 14,
   "y": 0,
   "z": -13,
   "ry": 1.219,
   "s": 1.12
  },
  {
   "id": "kiste-5",
   "type": "kiste",
   "x": 15.4,
   "y": 0,
   "z": -12.5,
   "ry": 1.889,
   "s": 1.16
  },
  {
   "id": "kiste-6",
   "type": "kiste",
   "x": -15,
   "y": 0,
   "z": 8,
   "ry": 1.751,
   "s": 1.06
  },
  {
   "id": "kiste-7",
   "type": "kiste",
   "x": -13.6,
   "y": 0,
   "z": 8.4,
   "ry": 1.365,
   "s": 1.11
  },
  {
   "id": "kiste-8",
   "type": "kiste",
   "x": 13,
   "y": 0,
   "z": 10,
   "ry": 0.651,
   "s": 1.08
  },
  {
   "id": "kiste-9",
   "type": "kiste",
   "x": 14.4,
   "y": 0,
   "z": 9.6,
   "ry": 0.144,
   "s": 1.18
  },
  {
   "id": "kiste-10",
   "type": "kiste",
   "x": -6,
   "y": 0,
   "z": -16,
   "ry": 1.669,
   "s": 1.01
  },
  {
   "id": "kiste-11",
   "type": "kiste",
   "x": 7,
   "y": 0,
   "z": -15,
   "ry": 2.362,
   "s": 1.07
  },
  {
   "id": "kiste-12",
   "type": "kiste",
   "x": 0,
   "y": 0,
   "z": -10,
   "ry": 0.915,
   "s": 0.99
  },
  {
   "id": "kiste-13",
   "type": "kiste",
   "x": -16,
   "y": 0,
   "z": -2,
   "ry": 1.396,
   "s": 1.1
  },
  {
   "id": "kiste-14",
   "type": "kiste",
   "x": 16,
   "y": 0,
   "z": 0,
   "ry": 0.471,
   "s": 1.06
  },
  {
   "id": "fass-1",
   "type": "fass",
   "x": -11,
   "y": 0,
   "z": -15,
   "ry": 1.213,
   "s": 1.0
  },
  {
   "id": "fass-2",
   "type": "fass",
   "x": 12,
   "y": 0,
   "z": -14.5,
   "ry": 0.448,
   "s": 1.0
  },
  {
   "id": "fass-3",
   "type": "fass",
   "x": -14.5,
   "y": 0,
   "z": 10.5,
   "ry": 2.293,
   "s": 1.0
  },
  {
   "id": "fass-4",
   "type": "fass",
   "x": 11,
   "y": 0,
   "z": 12,
   "ry": 0.144,
   "s": 1.0
  },
  {
   "id": "fass-5",
   "type": "fass",
   "x": -4,
   "y": 0,
   "z": 14,
   "ry": 0.425,
   "s": 1.0
  },
  {
   "id": "fass-6",
   "type": "fass",
   "x": 5,
   "y": 0,
   "z": 15,
   "ry": 1.699,
   "s": 1.0
  },
  {
   "id": "fass-7",
   "type": "fass",
   "x": 16,
   "y": 0,
   "z": -6,
   "ry": 0.532,
   "s": 1.0
  },
  {
   "id": "fass-8",
   "type": "fass",
   "x": -16,
   "y": 0,
   "z": 4,
   "ry": 0.041,
   "s": 1.0
  },
  {
   "id": "fass-9",
   "type": "fass",
   "x": 3,
   "y": 0,
   "z": -16.5,
   "ry": 2.732,
   "s": 1.0
  },
  {
   "id": "lampe-1",
   "type": "lampe",
   "x": -10,
   "y": 0,
   "z": 14,
   "ry": 0.0,
   "s": 1.0
  },
  {
   "id": "lampe-2",
   "type": "lampe",
   "x": 10,
   "y": 0,
   "z": 14,
   "ry": 0.0,
   "s": 1.0
  },
  {
   "id": "lampe-3",
   "type": "lampe",
   "x": -10,
   "y": 0,
   "z": -8,
   "ry": 0.0,
   "s": 1.0
  },
  {
   "id": "lampe-4",
   "type": "lampe",
   "x": 10,
   "y": 0,
   "z": -8,
   "ry": 0.0,
   "s": 1.0
  },
  {
   "id": "fels-1",
   "type": "fels",
   "x": -17,
   "y": 0,
   "z": -17,
   "ry": 2.161,
   "s": 0.8
  },
  {
   "id": "fels-2",
   "type": "fels",
   "x": 17,
   "y": 0,
   "z": 16,
   "ry": 2.683,
   "s": 0.8
  },
  {
   "id": "fels-3",
   "type": "fels",
   "x": -8,
   "y": 0,
   "z": 17,
   "ry": 0.643,
   "s": 0.8
  },
  {
   "id": "tor-1",
   "type": "tor",
   "x": 0,
   "y": 0,
   "z": 20.5,
   "ry": 3.142,
   "s": 1.0
  }
 ],
 "npcs": [
  {
   "id": "gegner-ratte-1",
   "kind": "gegner",
   "name": "Kellerratte",
   "x": -8,
   "z": -6,
   "ry": 0,
   "level": 1,
   "patrol": 6
  },
  {
   "id": "gegner-ratte-2",
   "kind": "gegner",
   "name": "Kellerratte",
   "x": 6,
   "z": -11,
   "ry": 0,
   "level": 1,
   "patrol": 6
  },
  {
   "id": "gegner-ratte-3",
   "kind": "gegner",
   "name": "Kellerratte",
   "x": 0,
   "z": 2,
   "ry": 0,
   "level": 1,
   "patrol": 6
  },
  {
   "id": "gegner-ratte-4",
   "kind": "gegner",
   "name": "Kellerratte",
   "x": -12,
   "z": 4,
   "ry": 0,
   "level": 1,
   "patrol": 6
  },
  {
   "id": "gegner-ratte-5",
   "kind": "gegner",
   "name": "Kellerratte",
   "x": 11,
   "z": -3,
   "ry": 0,
   "level": 1,
   "patrol": 6
  }
 ],
 "portals": [
  {
   "id": "eingang",
   "x": 0,
   "z": 17,
   "ry": 3.1416,
   "label": "Hinauf in die Taverne",
   "toMap": "grauwacht",
   "toPortal": "keller-portal"
  }
 ]
}`,Gn={grauwacht:qe,keller:Oe},We=document.getElementById("app"),$=new le({antialias:!0,powerPreference:"high-performance"});$.setPixelRatio(Math.min(window.devicePixelRatio,2));$.setSize(window.innerWidth,window.innerHeight);$.shadowMap.enabled=!0;$.shadowMap.type=de;$.toneMapping=ye;$.toneMappingExposure=1.08;We.appendChild($.domElement);const v=new pe;v.background=new wn(8893913);v.fog=new In(10338265,170,430);const Y=new he(58,window.innerWidth/window.innerHeight,.1,900),qn=new ue(13625087,6056778,.95);v.add(qn);const C=new ce(16773590,2.4);C.castShadow=!0;C.shadow.mapSize.set(2048,2048);C.shadow.camera.left=-58;C.shadow.camera.right=58;C.shadow.camera.top=58;C.shadow.camera.bottom=-58;C.shadow.camera.near=5;C.shadow.camera.far=190;C.shadow.bias=-6e-4;v.add(C);v.add(C.target);const F=new Se($),A=new Ce(F);v.add(A.group);const J=new Ge(20);J.onMessage(e=>b.info(`Server-Bestätigung: ${e.type}`));const r={pos:new P(0,0,42),vy:0,grounded:!0,yaw:Math.PI,speedNow:0,hp:100,maxHp:100,xp:0,level:1,gold:25,swingT:-1,swingCooldown:0,fly:!1,flyY:0,items:[{id:"schwert",name:"⚔ Eisenschwert",count:1,hint:"Linksklick: Schwertschlag"},{id:"trank",name:"🧪 Heiltrank",count:2,hint:"Taste Q: heilt 45 HP"},{id:"brot",name:"🍞 Brot",count:1,hint:"Für unterwegs (noch ohne Wirkung)"}]},fn=()=>100*r.level,xn=()=>r.items.find(e=>e.id==="trank"),sn=Rn({skin:15250572,shirt:4156814,pants:4866104,cloak:8007221,hair:3811868,weapon:!0});v.add(sn.group);const w={state:"sprich",kills:0,needed:3};let q=[],on=[],gn=[],kn=0,f=null,k=null,R=null,B=!1,L=!1,an=!1,On=!1;const p=new Ke(document.getElementById("ui"),{onPlay:()=>{B=!0,L=!1,p.showMenu(!1),b.info("Spiel gestartet")},onResume:()=>{L=!1,p.showEsc(!1)},onMainMenu:()=>{L=!0,p.showEsc(!1),p.showMenu(!0),B=!1},onDialogClose:()=>p.hideDialog(),onTeleport:(e,n,t)=>{vn(n,t),p.toast(`Teleport: ${e}`),b.info(`Admin-Teleport nach ${e} (${n}, ${t})`)},onToggleFly:()=>Wn()});function Wn(){r.fly=!r.fly,r.flyY=r.pos.y,r.vy=0,p.toast(r.fly?"Fliegen AN (Leertaste hoch, C runter)":"Fliegen AUS"),b.info(`Admin: Fliegen ${r.fly?"an":"aus"}`)}function vn(e,n){r.pos.x=e,r.pos.z=n,r.pos.y=k?k.heightAt(e,n):0,r.flyY=r.pos.y,r.vy=0,A.updateVisibility(r.pos)}function Ne(e){const n={skin:15250572,hair:3811868};return e.name.includes("Bürgermeisterin")?{...n,shirt:5978746,pants:3943504,cloak:8015779,hair:14209992}:e.kind==="wache"?{...n,shirt:5923952,pants:3817544,cloak:3033722,weapon:!0,hood:!1}:e.name.includes("Schmied")?{...n,shirt:7227955,pants:4536105,cloak:4010794,hair:2038294}:e.name.includes("Wirtin")?{...n,shirt:9321275,pants:6045752,cloak:10900282,hair:8014374}:{...n,shirt:5078074,pants:6048307,cloak:7049029}}function Ye(e,n){for(const t of e.npcs){const s=new T;let i=null,o=null;t.kind==="tier"?(o=t.name.includes("Huhn")?Ie():He(),s.add(o.group)):t.kind==="gegner"?(o=t.name.includes("Wolf")?Ae():Pe(),s.add(o.group)):(i=Rn(Ne(t)),s.add(i.group));const d=t.kind==="gegner"?"#ff9a8a":t.kind==="questgeber"?"#ffd75e":t.kind==="tier"?"#d8d3c8":"#ffffff",a=w.state!=="fertig"&&t.kind==="questgeber"?`❗ ${t.name}`:t.name,l=Dn(a,d);l.position.y=t.kind==="tier"||t.name.toLowerCase().includes("ratte")?1.25:2.35,s.add(l);const y=new Re;y.sprite.position.y=l.position.y-.42,s.add(y.sprite);const h=n.heightAt(t.x,t.z),x=new P(t.x,h,t.z);s.position.copy(x),s.rotation.y=t.ry,v.add(s);const c=t.kind==="gegner"?t.name.includes("Wolf")?55:30:999;q.push({def:t,group:s,fig:i,creature:o,pos:x,home:x.clone(),target:x.clone(),yaw:t.ry,hp:c,maxHp:c,alive:!0,respawnT:0,waitT:Math.random()*3,attackCd:0,speedNow:0,hpBar:y})}}function je(e,n){for(const t of e.portals){const s=new T,i=n.heightAt(t.x,t.z);s.position.set(t.x,i,t.z),s.rotation.y=t.ry;const o=new N({color:3811934,emissive:9067775,emissiveIntensity:1.5,roughness:.4}),d=new Q(new fe(1.35,.13,10,28),o);d.position.y=1.7,s.add(d);const a=new Q(new xe(1.28,28),new ge({color:6967248,transparent:!0,opacity:.4,side:ze}));a.position.y=1.7,s.add(a);const l=Dn(`🌀 ${t.label}`,"#cdb8ff");l.scale.set(2.1,.525,1),l.position.y=3.55,s.add(l),v.add(s),on.push({def:t,group:s,ring:d})}}function Qe(){for(const e of q)v.remove(e.group),Bn(e.group),e.hpBar.dispose();q=[];for(const e of on)v.remove(e.group),Bn(e.group);on=[];for(const e of gn)v.remove(e);gn=[],A.dispose(),k?.mesh&&v.remove(k.mesh),k?.dispose(),k=null}async function Nn(e,n){const t=Gn[e];if(!t)throw new Error(`Map unbekannt: ${e}`);p.showLoading(`Map „${e}“ wird geladen …`,.05),Qe();const s=F.disposeAll();s.textures>0&&b.info(`Ausgeladen: ${s.textures} Texturen, ${s.materials} Materialien freigegeben`);const i=JSON.parse(t),o=Fn(i);if(!o.ok)throw new Error(`Map ${e} ungültig: ${o.errors.join("; ")}`);f=o.map,k=new $e(f),R=new Ee(f);const d=new Set([f.terrain.texture,...ve(f.objects.map(c=>c.type))]);await F.loadSets([...d],(c,m,M)=>{p.showLoading(`${M} (${c}/${m})`,.1+.7*(m?c/m:1))}),p.showLoading("Welt wird gebaut …",.88),await new Promise(c=>setTimeout(c,10));const a=k.buildMesh(F.terrainMaterial(f.terrain.texture));v.add(a),A.build(f,k),Ye(f,k),je(f,k);const l=f.id==="keller";if(v.background=new wn(l?2366486:8893913),v.fog=new In(l?2366486:10338265,l?42:170,l?130:430),qn.intensity=l?.85:.95,C.intensity=l?.9:2.4,l)for(const c of f.objects.filter(m=>m.type==="lampe").slice(0,6)){const m=new me(16758861,60,26,1.8);m.position.set(c.x,k.heightAt(c.x,c.z)+3.4,c.z),v.add(m),gn.push(m)}j=l?6.5:9.5,kn=performance.now();const y=n?f.portals.find(c=>c.id===n):void 0;if(y){const c=Math.sin(y.ry),m=Math.cos(y.ry);r.pos.set(y.x+c*3.6,0,y.z+m*3.6),r.yaw=y.ry,O=y.ry}else r.pos.set(f.spawn.x,0,f.spawn.z),r.yaw=f.spawn.yaw,O=f.spawn.yaw;r.pos.y=k.heightAt(r.pos.x,r.pos.z),r.flyY=r.pos.y,r.vy=0,A.updateVisibility(r.pos);const h=A.stats(),x=F.stats();b.info(`Map „${f.name}“ geladen: ${h.objects} Objekte, ${h.cells} Zellen, ${h.mergedMeshes} gemergte Meshes, ${x.textures} Texturen (${x.vramEstimateMB} MB VRAM-Schätzung)`),p.showLoading("Fertig!",1),p.hideLoading(),dn(),H()}async function En(e){if(!an){an=!0;try{b.info(`Portal: ${e.label} → ${e.toMap}/${e.toPortal}`),J.send({type:"portal",payload:{from:f?.id,to:e.toMap}}),await Nn(e.toMap,e.toPortal),p.toast(`📍 ${f?.name}`)}catch(n){yn(n)}finally{an=!1}}}function H(){p.setStats(r.hp,r.maxHp,r.xp,fn(),r.level,r.gold)}function dn(){w.state==="sprich"?p.setQuest("Quest: Ratten im Keller","Sprich mit Bürgermeisterin Elna auf dem Marktplatz."):w.state==="ratten"?p.setQuest("Quest: Ratten im Keller",`Besiege 3 Ratten im Keller der Taverne. (${w.kills}/3)`):w.state==="abgabe"?p.setQuest("Quest: Ratten im Keller","Kehre zu Bürgermeisterin Elna zurück."):p.setQuest("","")}function Yn(e){for(r.xp+=e;r.xp>=fn();)r.xp-=fn(),r.level++,r.maxHp+=12,r.hp=r.maxHp,p.toast(`⭐ Stufe ${r.level} erreicht! HP aufgefüllt.`),b.info(`Stufenaufstieg: Stufe ${r.level}`);H()}function jn(e){let n=null,t=e;for(const s of q){if(!s.alive)continue;const i=s.pos.distanceTo(r.pos);i<t&&(t=i,n=s)}return n}function Xe(e){const n=e.def.name;if(e.yaw=Math.atan2(r.pos.x-e.pos.x,r.pos.z-e.pos.z),e.def.kind==="tier"){p.toast(n==="Huhn"?"🐔 Gack gack.":"🐑 Mäh.");return}if(e.def.kind==="gegner")return;let t="";e.def.kind==="questgeber"?(w.state==="sprich"?(w.state="ratten",t="Gut, dass Ihr da seid! In Wirtin Marlas Keller wimmelt es von Ratten, sie fressen ihre Vorräte. Besiegt 3 von ihnen – der Eingang ist bei der Taverne, südöstlich vom Marktplatz. Es gibt 50 Gold Belohnung!",p.toast("📜 Neue Quest: Besiege 3 Ratten im Keller"),J.send({type:"quest-accept",payload:{quest:"ratten"}})):w.state==="ratten"?t=`Die Ratten sind noch im Keller (${w.kills}/3 erledigt). Der Eingang ist bei der Taverne, südöstlich vom Marktplatz. Ihr schafft das!`:w.state==="abgabe"?(w.state="fertig",r.gold+=50,Yn(60),xn().count+=1,t="Ihr habt es geschafft! Marla kann wieder ruhig schlafen. Hier sind 50 Gold und ein Heiltrank. Grauwacht dankt Euch!",p.toast("✅ Quest abgeschlossen: +50 Gold, +60 XP, +1 Heiltrank"),J.send({type:"quest-complete",payload:{quest:"ratten"}}),H()):t="Grauwacht ist Euch dankbar. Genießt den Markttag!",dn()):n.includes("Händler")?r.gold>=15?(r.gold-=15,xn().count+=1,t="Ein Heiltrank für 15 Gold – gute Wahl! Taste Q, wenn es eng wird. Kommt gern wieder.",p.toast("🧪 Heiltrank gekauft (−15 Gold)"),H()):t="Heiltränke kosten 15 Gold, Freund. Ihr habt nicht genug dabei – die Bürgermeisterin sucht übrigens Hilfe, das bringt Gold.":n.includes("Wirtin")?t="Mein Keller ist gleich hier neben der Taverne – aber Vorsicht, da unten sind Ratten groß wie Katzen! Das Portal führt direkt hinunter.":n.includes("Schmied")?t="Euer Schwert sieht gut aus. Linksklick und die Ratten haben nichts zu lachen, ha!":e.def.kind==="wache"?t="Alles ruhig in Grauwacht. Draußen vor den Mauern streifen Wölfe umher – seid wachsam.":t="Ein schöner Tag in Grauwacht, nicht wahr?",p.showDialog(n,t),b.info(`Dialog: ${n}`)}function _e(){if(p.dialogOpen){p.hideDialog();return}const e=jn(3.4),n=f&&R&&performance.now()-kn>1200?R.portalNear(r.pos,f.portals,3.4):null,t=e?e.pos.distanceTo(r.pos):1/0,s=n?Math.hypot(r.pos.x-n.x,r.pos.z-n.z):1/0;if(n&&s<=t){En(n);return}if(e&&e.def.kind!=="gegner"){Xe(e);return}n&&En(n)}function Ve(){if(r.swingCooldown>0||p.dialogOpen)return;r.swingCooldown=.45,r.swingT=0;const e=Math.sin(r.yaw),n=Math.cos(r.yaw);for(const t of q){if(!t.alive||t.def.kind!=="gegner")continue;const s=t.pos.x-r.pos.x,i=t.pos.z-r.pos.z,o=Math.hypot(s,i);if(o>3||(o>.01?(s*e+i*n)/o:1)<.25&&o>1.4)continue;const a=Math.round(14+Math.random()*8+r.level*2);t.hp-=a,t.hpBar.set(Math.max(0,t.hp/t.maxHp)),o>.01&&(t.pos.x+=s/o*.55,t.pos.z+=i/o*.55),J.send({type:"attack",payload:{target:t.def.id,dmg:a}}),b.info(`Treffer: ${t.def.name} −${a} HP (${Math.max(0,t.hp)}/${t.maxHp})`),t.hp<=0&&Ze(t)}}function Ze(e){e.alive=!1,e.respawnT=25,e.group.visible=!1;const n=e.def.name.toLowerCase().includes("ratte"),t=n?25:45,s=n?4+Math.floor(Math.random()*6):10+Math.floor(Math.random()*9);r.gold+=s,Yn(t),p.toast(`⚔ ${e.def.name} besiegt: +${t} XP, +${s} Gold`),b.info(`${e.def.name} besiegt (+${t} XP, +${s} Gold), Respawn in 25 s`),n&&w.state==="ratten"&&(w.kills++,w.kills>=w.needed?(w.state="abgabe",p.toast("📜 Quest: Kehre zu Bürgermeisterin Elna zurück")):p.toast(`📜 Ratten: ${w.kills}/${w.needed}`),dn()),H()}function Ue(e,n){r.hp-=e,H(),b.warn(`${n} trifft dich: −${e} HP (${Math.max(0,Math.ceil(r.hp))}/${r.maxHp})`),r.hp<=0&&(r.hp=r.maxHp,f&&vn(f.spawn.x,f.spawn.z),p.toast("💀 Du wurdest besiegt und wachst am Spawn wieder auf."),b.warn("Spieler besiegt → Respawn am Spawn"),H())}function Je(){const e=xn();if(e.count<=0){p.toast("🧪 Keine Heiltränke mehr! Händler Tammo verkauft welche.");return}if(r.hp>=r.maxHp){p.toast("HP ist schon voll.");return}e.count--,r.hp=Math.min(r.maxHp,r.hp+45),p.toast(`🧪 Heiltrank benutzt (+45 HP, noch ${e.count})`),H()}const S=new Set;let O=Math.PI,U=.38,j=9.5,Mn=!1,Sn=0,Qn=0,rn={x:0,y:0};window.addEventListener("keydown",e=>{if(e.code==="F1"){e.preventDefault(),p.toggleAdmin(Xn());return}e.code==="Space"&&e.preventDefault(),!e.repeat&&(S.add(e.code),B&&(e.code==="Escape"&&(p.dialogOpen?p.hideDialog():p.inventoryOpen?p.toggleInventory(r.items,r.gold):(L=!L,p.showEsc(L))),!L&&(e.code==="KeyE"?_e():e.code==="KeyQ"?Je():e.code==="KeyI"?p.toggleInventory(r.items,r.gold):e.code==="KeyL"?p.toggleLog():e.code==="KeyF"&&(p.adminOpen?Wn():p.toast("Fliegen geht über das Admin-Menü (F1, dann F).")))))});window.addEventListener("keyup",e=>S.delete(e.code));window.addEventListener("blur",()=>S.clear());$.domElement.addEventListener("pointerdown",e=>{Mn=!0,Sn=0,Qn=performance.now(),rn={x:e.clientX,y:e.clientY}});window.addEventListener("pointermove",e=>{if(!Mn)return;const n=e.clientX-rn.x,t=e.clientY-rn.y;rn={x:e.clientX,y:e.clientY},Sn+=Math.abs(n)+Math.abs(t),B&&!L&&(O-=n*.0052,U=zn.clamp(U+t*.0042,-.08,1.3))});window.addEventListener("pointerup",e=>{const n=Sn>7||performance.now()-Qn>400;Mn=!1,!n&&e.button===0&&B&&!L&&e.target===$.domElement&&Ve()});window.addEventListener("wheel",e=>{B&&(j=zn.clamp(j+Math.sign(e.deltaY)*1.1,4,18))},{passive:!0});window.addEventListener("resize",()=>{Y.aspect=window.innerWidth/window.innerHeight,Y.updateProjectionMatrix(),$.setSize(window.innerWidth,window.innerHeight)});function Xn(){const e=F.stats();return`Map: ${f?.name??"-"} (${f?.id??"-"})
Pos: ${r.pos.x.toFixed(1)}, ${r.pos.y.toFixed(1)}, ${r.pos.z.toFixed(1)}
Fliegen: ${r.fly?"AN":"aus"} · Quest: ${w.state} (${w.kills}/${w.needed})
Texturen: ${e.textures} · Geometrien entsorgt: ${e.geometriesDisposed}`}const nt=new P;function _n(e){if(!f||!k||!R)return;r.swingCooldown=Math.max(0,r.swingCooldown-e),r.swingT>=0&&(r.swingT+=e/.38,r.swingT>=1&&(r.swingT=-1));const n=nt.set(Math.sin(O),0,Math.cos(O)),t=new P(-n.z,0,n.x),s=new P;B&&((S.has("KeyW")||S.has("ArrowUp"))&&s.add(n),(S.has("KeyS")||S.has("ArrowDown"))&&s.sub(n),(S.has("KeyD")||S.has("ArrowRight"))&&s.add(t),(S.has("KeyA")||S.has("ArrowLeft"))&&s.sub(t));const i=S.has("ShiftLeft")||S.has("ShiftRight"),o=r.fly?15:i?8.6:5.2;if(s.lengthSq()>0){s.normalize(),r.pos.addScaledVector(s,o*e);let l=Math.atan2(s.x,s.z)-r.yaw;for(;l>Math.PI;)l-=Math.PI*2;for(;l<-Math.PI;)l+=Math.PI*2;r.yaw+=l*Math.min(1,e*14),r.speedNow=o}else r.speedNow=0;r.fly||R.resolve(r.pos,.45);const d=k.heightAt(r.pos.x,r.pos.z);r.fly?(S.has("Space")&&(r.flyY+=9*e),S.has("KeyC")&&(r.flyY-=9*e),r.flyY=Math.max(d,r.flyY),r.pos.y=r.flyY,r.grounded=!1):(S.has("Space")&&r.grounded&&(r.vy=7.6,r.grounded=!1),r.vy-=21*e,r.pos.y+=r.vy*e,r.pos.y<=d&&(r.pos.y=d,r.vy=0,r.grounded=!0)),sn.group.position.copy(r.pos),sn.group.rotation.y=r.yaw,$n(sn,e,r.grounded||r.fly?r.speedNow:0,r.swingT);for(const a of q){if(!a.alive){a.respawnT-=e,a.respawnT<=0&&(a.alive=!0,a.hp=a.maxHp,a.pos.copy(a.home),a.hpBar.set(1),a.group.visible=!0,b.info(`${a.def.name} ist wieder da (Respawn)`));continue}a.attackCd=Math.max(0,a.attackCd-e);const l=a.pos.distanceTo(r.pos);let y=0;if(a.def.kind==="gegner"&&l<11&&B)a.yaw=Math.atan2(r.pos.x-a.pos.x,r.pos.z-a.pos.z),l>1.55?(y=a.def.name.includes("Wolf")?4.4:3.4,a.pos.x+=Math.sin(a.yaw)*y*e,a.pos.z+=Math.cos(a.yaw)*y*e,R.resolve(a.pos,.4)):a.attackCd<=0&&(a.attackCd=1.3,Ue(a.def.name.includes("Wolf")?11:6,a.def.name));else if((a.def.patrol??0)>0)if(Math.hypot(a.target.x-a.pos.x,a.target.z-a.pos.z)<.6){if(a.waitT-=e,a.waitT<=0){const x=Math.random()*Math.PI*2,c=Math.random()*(a.def.patrol??0);a.target.set(a.home.x+Math.sin(x)*c,0,a.home.z+Math.cos(x)*c),a.waitT=1.5+Math.random()*3.5}}else a.yaw=Math.atan2(a.target.x-a.pos.x,a.target.z-a.pos.z),y=a.def.kind==="tier"?1.1:1.7,a.pos.x+=Math.sin(a.yaw)*y*e,a.pos.z+=Math.cos(a.yaw)*y*e,a.def.kind!=="tier"&&R.resolve(a.pos,.4);a.speedNow=y,a.pos.y=k.heightAt(a.pos.x,a.pos.z),a.group.position.copy(a.pos),a.group.rotation.y=a.yaw,a.fig&&$n(a.fig,e,y),a.creature&&Fe(a.creature,e,y)}}const V=new P;function et(e){V.copy(r.pos).add(new P(0,1.7,0));const n=Math.sin(O)*Math.cos(U),t=Math.cos(O)*Math.cos(U),s=new P(V.x-n*j,V.y+Math.sin(U)*j,V.z-t*j),i=(k?k.heightAt(s.x,s.z):0)+.6;s.y=Math.max(s.y,i);const o=1-Math.exp(-e*22);Y.position.lerp(s,Y.position.lengthSq()===0?1:o),Y.lookAt(V),C.position.set(r.pos.x+55,r.pos.y+80,r.pos.z+30),C.target.position.copy(r.pos)}let Z={fps:0,drawCalls:0,triangles:0},hn=60,un=0,cn=0;function Vn(e,n){requestAnimationFrame(i=>Vn(i,e));const t=Math.min(.1,(e-n)/1e3||.016);if(t>0&&(hn=hn*.94+1/t*.06),B&&!L&&!an){tn+=t;const i=1/60;let o=0;for(;tn>=i&&o<10;)_n(i),tn-=i,o++;o>=10&&(tn=0)}else f&&tt(t);const s=e/1e3;for(const i of on){i.ring.rotation.z=s*.7;const o=1+Math.sin(s*2.4)*.045;i.ring.scale.setScalar(o)}if(cn-=t,cn<=0&&(cn=.3,A.updateVisibility(r.pos)),et(t),$.render(v,Y),Z={fps:Math.round(hn),drawCalls:$.info.render.calls,triangles:$.info.render.triangles},un-=t,un<=0&&f){un=.15;const i=A.stats(),o=F.stats();p.setPerf(`<b>${Z.fps} FPS</b> · ${Z.drawCalls} Draw Calls<br>${(Z.triangles/1e3).toFixed(0)}k Dreiecke · Zellen ${i.activeCells}/${i.cells}<br>Texturen ${o.textures} · VRAM ≈ ${o.vramEstimateMB} MB<br>Objekte ${i.objects} → ${i.mergedMeshes} Meshes`),p.setCoords(r.pos.x,r.pos.y,r.pos.z,f.name),p.setAdminInfo(Xn());const d=[...q.filter(a=>a.alive).map(a=>({x:a.pos.x,z:a.pos.z,color:a.def.kind==="gegner"?"#ff6a5e":a.def.kind==="questgeber"?"#ffd75e":a.def.kind==="tier"?"#e8e2d4":"#7fd67f",r:a.def.kind==="questgeber"?3.6:2.4})),...f.portals.map(a=>({x:a.x,z:a.z,color:"#b48ce0",r:3.4}))];if(p.drawMinimap(f.size,{x:r.pos.x,z:r.pos.z,yaw:r.yaw},d),B&&!L&&!p.dialogOpen){const a=jn(3.4),l=performance.now()-kn>1200?R?.portalNear(r.pos,f.portals,3.4):null;a&&a.def.kind!=="gegner"?p.setPrompt(`E – Mit ${a.def.name} sprechen`):l?p.setPrompt(`E – ${l.label} betreten`):p.setPrompt(null)}else p.setPrompt(null)}}let tn=0;function tt(e){const n=B;B=!1,_n(Math.min(e,1/30)),B=n}function yn(e){const n=e instanceof Error?e.message:String(e);b.error(n),p.showError(n),p.hideLoading()}window.addEventListener("error",e=>yn(e.error??e.message));window.addEventListener("unhandledrejection",e=>yn(e.reason));const st={get ready(){return On},perf:()=>{const e=A.stats(),n=F.stats();return{...Z,activeCells:e.activeCells,textures:n.textures,vramEstimateMB:n.vramEstimateMB}},teleport:(e,n)=>vn(e,n),mapId:()=>f?.id??null,questState:()=>w.state,playerPos:()=>({x:r.pos.x,y:r.pos.y,z:r.pos.z})};window.__auralis=st;async function it(){const e=ke();b.info(`Auralis Neu startet · Katalog: ${e.types} Typen`);const n=new URLSearchParams(window.location.search);let t="grauwacht";if(n.get("testmap")==="1")try{const i=localStorage.getItem("auralis-neu-testmap");if(i){const o=JSON.parse(i),d=Fn(o);d.ok?(Gn[d.map.id]=i,t=d.map.id,b.info(`Testmap aus Editor geladen: ${d.map.name} (${d.map.id})`)):b.error(`Testmap ungültig, lade Grauwacht: ${d.errors.join("; ")}`)}}catch(i){b.error(`Testmap konnte nicht gelesen werden, lade Grauwacht: ${String(i)}`)}p.showLoading("Welt wird geladen …",.02),await Nn(t),On=!0,dn(),H(),new URLSearchParams(window.location.search).get("autostart")==="1"&&(B=!0,p.showMenu(!1),b.info("Autostart (Testmodus)")),b.info("Bereit. Hauptmenü sichtbar – „Spielen“ startet.")}it().catch(yn);requestAnimationFrame(e=>Vn(e,e));
