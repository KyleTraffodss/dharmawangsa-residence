import type {UICallbacks,UIView} from './types';
import {button,el,elevation,type Glyph} from './components';
import {makeBindings} from './bindings';
import {makeHUD} from './hud';
import {floorMap,settingsPanel,weatherPanel} from './panels';
import './residence.css';
import '../creative.css';
export type {UICallbacks,UIView} from './types';
type Panel='home'|'settings'|'controls'|'credits'|'save'|'map'|'weather'|'confirm';

export function mountUI(host:HTMLElement,cb:UICallbacks){
  const root=el('section','d-ui');root.lang='id';root.setAttribute('aria-label','Dharmawangsa Residence');host.replaceChildren(root);
  const shell=el('div','d-shell'),notice=el('div','d-notice');
  notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');notice.hidden=true;
  const binds=makeBindings();
  const hud=makeHUD(root,cb,binds.keyName);
  root.append(shell,notice);
  let v:UIView,previous:UIView['mode']|undefined,previousPanel:UIView['panel'];
  let sub:Panel='home',backTo:Panel='home',lastButton='',restoreFocus='',lastSave=false;
  let modal:HTMLElement|undefined,phaseNode:HTMLElement|undefined;
  let photoCapture:HTMLButtonElement|undefined;
  let confirmation:{question:string;description:string;accept:string;action:()=>void}|null=null;

  function show(panel:Panel){
    const focus=document.activeElement;
    if(sub==='home'&&panel!=='home')lastButton=focus?.textContent||'';
    binds.cancel();sub=panel;
    redraw();
  }
  function back(){
    const prev=sub==='confirm'?backTo:'home';confirmation=null;
    if(prev==='home')restoreFocus=lastButton;
    show(prev);
  }
  function check(question:string,description:string,accept:string,action:()=>void){
    confirmation={question,description,accept,action};backTo=sub;show('confirm');
  }
  const setting=()=>show('settings');
  const controls=()=>show('controls');

  function mainMenu(pause:boolean){
    const menu=el('div','d-menu');
    const title=el('h1','d-title',pause?(v.creative?'Jeda kreatif':'Jeda'):'Dharmawangsa');
    title.id='d-heading';
    if(!pause){
      title.setAttribute('translate','no');
      title.append(el('span','d-name','Residence'));
      menu.append(elevation());
    }
    const list=el('nav','d-menu-list');
    list.setAttribute('aria-label',pause?'Menu jeda':'Menu utama');
    const row=(label:string,icon:Glyph,run:()=>void)=>list.append(button(label,run,'d-row',icon));
    const main=(label:string,run:()=>void)=>list.append(button(label,run,'d-primary','go'));
    const creativeEntry=()=>{
      if(!cb.creative)return;
      if(v.creativeRecovery&&cb.resetCreative){
        row('Pulihkan mode kreatif','reset',()=>check('Atur ulang rumah kreatif?',
          'Simpanan kreatif tidak bisa dibaca. Ganti hanya simpanan kreatif dengan rumah awal? Simpanan eksplorasi tetap utuh.',
          'Atur ulang',cb.resetCreative!));
      }else row(v.creative?'Kembali ke eksplorasi':'Mode kreatif',v.creative?'door':'furnish',()=>cb.creative!(!v.creative));
    };
    if(!pause){
      if(v.hasSave){
        main('Lanjutkan',()=>cb.start(true));
        row('Permainan baru','plus',()=>check('Mulai lagi?','Permainan baru menggantikan simpanan di perangkat ini.','Mulai lagi',()=>cb.start(false)));
      }else main('Mulai bermain',()=>cb.start(false));
      creativeEntry();
      row('Pengaturan','settings',setting);
      row('Kontrol','keys',controls);
      row('Kredit','book',()=>show('credits'));
    }else {
      main('Lanjut bermain',cb.resume);
      creativeEntry();
      if(v.zones?.length)row('Denah rumah','map',()=>show('map'));
      row('Waktu dan cuaca','sky',()=>show('weather'));
      if(cb.photo)row('Mode foto','photo',cb.photo);
      if(cb.save||cb.load||cb.exportSave||cb.importSave)row('Simpanan','saves',()=>show('save'));
      row('Pengaturan','settings',setting);
      row('Kontrol','keys',controls);
      if(cb.reset)row('Kembali ke gerbang','reset',cb.reset);
      if(cb.title)row('Menu utama','door',()=>check('Ke menu utama?','Perubahan yang belum disimpan bisa hilang.','Ke menu utama',cb.title!));
    }
    menu.append(title,list);
    if(v.fallback)menu.append(el('p','d-compat',v.fallback));
    return menu;
  }
  function saves(body:HTMLElement){
    if(v.creative)body.append(el('p','d-note','Mode kreatif punya simpanan tersendiri. Perubahan baru tersimpan setelah kamu memilih Taruh.'));
    body.append(el('p','d-note',v.hasSave?'Satu simpanan di peramban ini.':'Belum ada simpanan di peramban ini.'));
    if(cb.save)body.append(button('Simpan sekarang',()=>cb.save!(),'d-primary','saves'));
    if(cb.load&&v.hasSave)body.append(button('Muat simpanan',()=>check('Muat simpanan?','Perubahan sejak terakhir menyimpan akan hilang.','Muat',()=>{cb.load!();if(v.mode==='pause')show('home');}),'d-row','reset'));
    if(cb.exportSave)body.append(button('Unduh cadangan',cb.exportSave,'d-row','down'));
    if(cb.importSave){
      const upload=el('input');upload.type='file';upload.accept='.json,application/json';upload.hidden=true;upload.name='Cadangan';
      upload.onchange=()=>{
        const file=upload.files?.[0];upload.value='';if(!file)return;
        check('Buka cadangan?','Isi “'+file.name+'” akan menggantikan keadaan sekarang.','Buka',()=>{cb.importSave!(file);if(v.mode==='pause')show('save');});
      };
      body.append(upload,button('Buka cadangan',()=>upload.click(),'d-row','up'));
    }
    if(v.creative&&cb.resetCreative)body.append(button('Atur ulang mode kreatif',()=>check('Atur ulang rumah kreatif?',
      'Semua penataan dan progres kreatif di browser ini akan kembali ke awal. Simpanan eksplorasi tidak berubah.','Atur ulang',cb.resetCreative!),'d-row','reset'));
  }
  function drawPanel(){
    const pane=el('section','d-panel');
    const head=el('header','d-head'),body=el('div','d-body'),foot=el('footer','d-foot');
    let label='';
    switch(sub){
      case 'confirm': {
        const q=confirmation!;label=q.question;
        body.append(el('p','d-note',q.description));
        foot.append(button('Batal',back,'d-line'),button(q.accept,q.action,'d-primary'));
        break;
      }
      case 'save':label='Simpanan';saves(body);break;
      case 'map':label='Denah rumah';floorMap(body,v);break;
      case 'weather':label='Waktu dan cuaca';weatherPanel(body,foot,v,cb,back);break;
      case 'settings': label='Pengaturan';settingsPanel(body,foot,v,cb,back);break;
      case 'controls':label='Kontrol';binds.controls(body,!!v.touch,!!cb.creative,!!cb.capture);break;
      case 'credits':
        label='Kredit';
        body.append(el('h3','','Dharmawangsa Residence'),el('p','d-note','Rumah modern tropis berdasarkan dua papan desain dari pemilik proyek. Tata ruang disesuaikan untuk dijelajahi.'),
          el('h3','','Produksi'),el('p','d-note','Desain interaksi, model dan suara orisinal oleh tim proyek Dharmawangsa.'),
          el('h3','','Teknologi'),el('p','d-note','Three.js, Rapier, Web Audio dan TypeScript. Tekstur dari Poly Haven (CC0).'));
        break;
    }
    const heading=el('h2','',label);heading.id='d-heading';
    head.append(heading,button('Tutup',back,'d-close','close',true));
    pane.append(head,body);if(foot.childElementCount)pane.append(foot);
    return pane;
  }
  function redraw(){
    shell.replaceChildren();shell.hidden=v.mode==='play';modal=undefined;phaseNode=undefined;photoCapture=undefined;
    shell.className='d-shell is-'+v.mode+(sub!=='home'?' has-panel panel-'+sub:'');
    if(shell.hidden)return;
    if(v.mode==='loading'||v.mode==='error'){
      const status=el('div','d-load');
      phaseNode=el('p','d-note',v.phase||(v.mode==='error'?'Coba muat ulang halaman.':'Menyiapkan rumah…'));phaseNode.setAttribute('role','status');
      status.append(elevation(),el('h1','d-title',v.mode==='loading'?'Dharmawangsa':'Rumah belum bisa dibuka'),phaseNode);
      if(v.mode==='error')status.append(button('Coba lagi',cb.retry??(()=>location.reload()),'d-primary','reset'));
      shell.append(status);return;
    }
    if(v.mode==='photo'){
      const photo=el('div','d-photo-bar');
      photo.append(button('Kembali bermain',cb.resume,'d-row','close'));
      if(cb.capture){
        photoCapture=button('Ambil foto (PNG)',cb.capture,'d-primary','photo');
        photoCapture.setAttribute('aria-keyshortcuts','F8');
        photoCapture.title='Unduh gambar kamera tanpa HUD (F8)';
        if(!v.touch)photoCapture.append(el('kbd','','F8'));
        photo.append(photoCapture);
      }
      shell.append(photo);return;
    }
    modal=sub==='home'?mainMenu(v.mode==='pause'):drawPanel();
    modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-labelledby','d-heading');
    shell.append(modal);
    const buttons=Array.from(modal.querySelectorAll('button'));
    const focus=buttons.find(b=>restoreFocus&&b.textContent===restoreFocus)??buttons[0];
    restoreFocus='';
    if(focus)focus.focus({preventScroll:true});
  }
  function update(next:UIView){
    const changed=previous!==next.mode;
    const repaint=changed||previousPanel!==next.panel||!!v?.creative!==!!next.creative||v?.creativeRecovery!==next.creativeRecovery;
    if(!v||next.settings.textScale!==v.settings.textScale)root.style.setProperty('--ui-scale',String(next.settings.textScale));
    if(!v||next.settings.reducedMotion!==v.settings.reducedMotion)root.classList.toggle('d-still',next.settings.reducedMotion);
    const saveChanged=lastSave!==!!next.hasSave;
    const compatibility=v?.fallback!==next.fallback;
    v=next;lastSave=!!next.hasSave;
    if(repaint){
      previous=next.mode;previousPanel=next.panel;
      lastButton='';restoreFocus='';confirmation=null;
      show(v.mode==='pause'&&v.panel?v.panel:'home');
    }else if(saveChanged&&(sub==='save'||v.mode==='title'&&sub==='home')||compatibility&&sub==='home'&&v.mode!=='play')redraw();
    if(phaseNode&&v.phase&&v.phase!==phaseNode.textContent)phaseNode.textContent=v.phase;
    if(notice.textContent!==(v.message??'')){
      notice.textContent=v.message??'';notice.hidden=!v.message;
    }
    if(photoCapture){
      const busy=!!v.captureBusy;
      const label=busy?'Mengambil foto...':'Ambil foto (PNG)';
      const text=photoCapture.querySelector('span');
      if(text&&text.textContent!==label)text.textContent=label;
      if(photoCapture.disabled!==busy)photoCapture.disabled=busy;
      if(photoCapture.getAttribute('aria-busy')!==String(busy))photoCapture.setAttribute('aria-busy',String(busy));
    }
    hud.update(v);
  }
  const onKey=(e:KeyboardEvent)=>{
    if(!v||e.isComposing||v.mode==='play'||v.mode==='loading'||v.mode==='error')return;
    if(binds.listen(e))return;
    if(e.key==='Escape'){
      e.stopImmediatePropagation();e.preventDefault();
      if(!e.repeat){
        if(sub!=='home')back();
        else if(v.mode==='pause'||v.mode==='photo')cb.resume();
      }
      return;
    }
    if(!modal)return;
    if(e.key==='Tab'||(sub==='home'&&(e.key==='ArrowDown'||e.key==='ArrowUp'))){
      const items=Array.from(modal.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([hidden]),select'));
      const index=items.indexOf(document.activeElement as HTMLElement);
      const reverse=e.shiftKey||e.key==='ArrowUp';
      if(e.key!=='Tab'||(reverse?index<=0:index<0||index===items.length-1)){
        e.preventDefault();items[(index+(reverse?-1:1)+items.length)%items.length]?.focus();
      }
    }
  };
  window.addEventListener('keydown',onKey,true);
  root.addEventListener('click',e=>{if((e.target as Element)?.closest?.('button'))cb.uiSound?.();},true);
  return {update,mapKey:binds.mapKey,dispose(){window.removeEventListener('keydown',onKey,true);hud.dispose();root.remove();}};
}
