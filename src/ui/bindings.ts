import {button, el, formatKey} from './components';
const store='dharmawangsa.keys.1';
const bindings:Record<string,string>={
  KeyW:'Maju', KeyS:'Mundur', KeyA:'Geser kiri', KeyD:'Geser kanan',
  KeyQ:'Lihat kiri',KeyR:'Lihat kanan',ShiftLeft:'Berlari',Space:'Lompat / naik di air',
  KeyC:'Merunduk / menyelam',KeyE:'Gunakan',KeyF:'Periksa',KeyX:'Aksi lain',
  KeyV:'Putar benda',KeyG:'Letakkan',KeyT:'Lempar'
};
const allowed=/^(Key[A-Z]|Digit[0-9]|Space|ShiftLeft)$/;
function valid(obj:unknown):obj is Record<string,string>{
  if(!obj||typeof obj!=='object'||Array.isArray(obj))return false;
  const k=Object.keys(obj);
  return k.length===Object.keys(bindings).length&&k.every(name=>Object.hasOwn(bindings,name))&&
    Object.values(obj).every(code=>typeof code==='string'&&allowed.test(code))&&new Set(Object.values(obj)).size===k.length;
}
const fresh=()=>Object.fromEntries(Object.keys(bindings).map(k=>[k,k]));
export function makeBindings(){
  let keys=fresh();
  try {const saved=JSON.parse(localStorage.getItem(store)??'null');if(valid(saved))keys=saved;}catch{ /* session only */ }
  const mapKey=(code:string)=>{
    for(const logical in keys) if(keys[logical]===code)return logical;
    return Object.hasOwn(keys,code)?'Unbound':code;
  };
  const keyName=(code:string)=>formatKey(keys[code]||code);
  let capture:((code:string)=>void)|null=null;
  const listen=(e:KeyboardEvent)=>{
    if(!capture||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return false;
    e.preventDefault();e.stopImmediatePropagation();capture(e.code);return true;
  };
  function controls(host:HTMLElement,touch:boolean,creative=false,screenshot=false){
    const desc=touch?'Geser tuas kiri untuk berjalan. Usap sisi kanan untuk melihat sekitar. Arahkan titik ke benda, lalu ketuk aksinya.':'Gerakkan tetikus atau gunakan tombol panah untuk melihat sekitar. Arahkan titik ke benda. Gulir roda tetikus atau tekan [ dan ] untuk memilih aksi.';
    host.append(el('p','d-note',desc));
    const editHint=el('p','d-note');
    const refreshHint=()=>{
      if(!creative)return;
      const directions=['KeyW','KeyA','KeyS','KeyD'].map(keyName).join('/');
      editHint.textContent=touch
        ? 'Mode kreatif: pilih perabot, lalu geser dengan tuas. Gunakan tombol di layar untuk memutar, meletakkan, atau membatalkan.'
        : 'Mode kreatif: '+keyName('KeyE')+' untuk memilih atau meletakkan perabot, '+directions+' untuk menggeser, '+keyName('KeyV')+' untuk memutar, dan '+keyName('KeyG')+' untuk batal. Ctrl+Z untuk mengurungkan, Ctrl+Shift+Z untuk mengulangi.';
    };
    if(creative){refreshHint();host.append(editHint);}
    host.append(el('p','d-note',touch?'Ketuk jeda untuk membuka denah. Daftar di bawah berlaku jika memakai papan ketik.':'Esc membuka jeda. Tab membuka denah. H membunyikan klakson saat mengemudi (jika tidak dipetakan ke aksi lain). Pilih tombol di bawah untuk menggantinya.'));
    if(screenshot)host.append(el('p','d-note',touch?'Ketuk ikon kamera untuk mengunduh foto PNG tanpa HUD.':'F8 atau ikon kamera mengambil foto PNG langsung tanpa HUD, saat bermain maupun di Mode foto.'));
    const live=el('div','d-feedback');live.setAttribute('role','status');
    const list=el('div','d-bindings');
    const persist=(label:string)=>{
      refreshHint();
      try{localStorage.setItem(store,JSON.stringify(keys));live.textContent=label;}
      catch{live.textContent='Tombol berubah untuk sesi ini saja.';}
    };
    const redraw=()=>{
      list.replaceChildren();
      for(const [logical,name] of Object.entries(bindings)){
        const entry=button(name,()=>{
          if(capture)capture('Escape');
          key.textContent='…';entry.setAttribute('aria-pressed','true');
          live.textContent='Tekan huruf, angka, Shift kiri, atau Spasi. Esc untuk batal.';
          capture=(code:string)=>{
            const stop=()=>{capture=null;entry.removeAttribute('aria-pressed');key.textContent=keyName(logical);};
            if(code==='Escape'){stop();live.textContent='';return;}
            if(!allowed.test(code)){live.textContent='Gunakan huruf, angka, Shift kiri, atau Spasi.';return;}
            const match=mapKey(code);
            if(match!==logical&&Object.hasOwn(bindings,match)){
              live.textContent=formatKey(code)+' sudah dipakai untuk '+bindings[match].toLowerCase()+'. Pilih tombol lain.';return;
            }
            keys[logical]=code;stop();persist(name+': '+keyName(logical));
          };
        },'d-binding');
        const key=el('kbd','',keyName(logical));
        entry.append(key);
        entry.addEventListener('blur',()=>{if(entry.hasAttribute('aria-pressed'))capture?.('Escape');});
        list.append(entry);
      }
    };
    redraw();host.append(live,list,button('Pulihkan tombol bawaan',()=>{capture=null;keys=fresh();redraw();persist('Tombol bawaan dipulihkan.');},'d-line','reset'));
  }
  return {mapKey,keyName,listen,controls,cancel:()=>{capture=null;}};
}
