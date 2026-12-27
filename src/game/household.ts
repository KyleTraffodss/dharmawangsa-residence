import { poolsOf, type Entity, type Environment, type V3 } from '../contract.ts';
import type { Action, ActionResult, EventSink, LiveState } from './types.ts';
import { clamp, dist, motion, type Box } from './geometry.ts';
import { RADIUS, type SceneIndex } from './scene.ts';
import type { Handling } from './carry.ts';
import type { Walker } from './player.ts';

const cycleLength:Record<string,number>={washer:24,dishwasher:18,oven:24,microwave:8,coffee:7,brew:7,cooktop:14,kettle:9,flush:3,soap:1,bell:1,doorbell:1,intercom:1,horn:.6};
const stages:Record<string,string>={washer:'Cucian bersih',dishwasher:'Piring bersih',oven:'Matang',microwave:'Hangat',coffee:'Kopi siap',brew:'Kopi siap',cooktop:'Masakan matang',kettle:'Air panas',flush:'Bersih'};
const tv=['Pesisir','Kebun tropis','Kota malam'];
const desk=['Agenda hari ini','Catatan rumah','Jam meja'];
const action=(id:string,label:string):Action=>({id,label});
const adjustable=(e:Entity)=>e.kind==='dimmer'||['ac','shower','tap','bath','cooktop','fan','fireplace','sprinkler','hose','hood','oven'].includes(effect(e));
const isDoor=(e:Entity)=>e.kind==='hinge'||e.kind==='slider'||e.kind==='curtain';
const isDrink=(e:Entity)=>['drink','glass','mug','kettle','pot','cup'].includes(effect(e));
const isDrain=(e:Entity)=>['drain','sink','bath-drain','tub-drain'].includes(effect(e));
const isWater=(e:Entity)=>['water','tap','shower','faucet','bath','sink-tap','basin','tub','hose','sprinkler'].includes(effect(e))||e.kind==='water'&&!isDrain(e)&&effect(e)!=='flush';
const isSeat=(e:Entity)=>e.kind==='seat'||e.kind==='lie';
const openTitle=(e:Entity,s:LiveState)=>action(s.value?'close':'open',s.value?'Tutup':'Buka');
function effect(e:Entity){
  const fx=(e.effect??'').toLowerCase();
  if(fx)return fx;
  const words=(e.label+' '+e.id).toLowerCase();
  if(/intercom|interkom|bell|bel pintu/.test(words))return 'bell';
  if(/remote|remot/.test(words))return 'remote';
  if(/gelas|cangkir|mug/.test(words))return 'drink';
  if(/komputer|laptop/.test(words))return 'computer';
  return e.kind;
}
function soundFor(e:Entity,on:boolean){
  if(e.kind==='hinge')return on?'hinge':'close';
  if(e.kind==='slider'||e.kind==='curtain')return e.kind;
  if(e.kind==='vehicle'||effect(e)==='engine')return 'vehicle';
  if(e.kind==='water'||isWater(e)||effect(e)==='flush')return 'water';
  if(e.kind==='light'||e.kind==='dimmer')return 'light';
  if(['bell','doorbell','intercom'].includes(effect(e)))return 'bell';
  return e.kind==='screen'?'screen':e.kind==='appliance'?'appliance':'switch';
}
export function initialState(e:Entity):LiveState{
  const value=clamp(e.initial??0,0,1);
  const s:LiveState={value,current:value};
  if(e.kind==='carry'){s.position=[...e.position];s.rotation=[0,0,0];}
  if(e.kind==='screen'||effect(e)==='ac'){s.channel=0;s.level=.5;}
  if(isWater(e)||isDrink(e)||isDrain(e))s.fill=0;
  if(adjustable(e))s.level=value||1;
  if(effect(e)==='ac')s.temperature=24;
  if(effect(e)==='oven')s.temperature=180;
  return s;
}

export class Household {
  scene:SceneIndex; walker:Walker; handling:Handling; emit:EventSink;
  private taps=new Map<Entity,Entity|undefined>();
  private moving=new Set<Entity>();
  private pairedGates=new Map<string,Entity[]>();
  private timed=new Set<Entity>();
  private linked=new Map<Entity,Entity>();
  private warnings=new Map<string,number>();
  private seconds=0;
  private vehicleObstructed:(boxes:readonly Box[])=>boolean;
  constructor(scene:SceneIndex,walker:Walker,handling:Handling,emit:EventSink,vehicleObstructed:(boxes:readonly Box[])=>boolean=()=>false){
    this.vehicleObstructed=vehicleObstructed;
    this.scene=scene;this.walker=walker;this.handling=handling;this.emit=emit;
    const entities=scene.world.entities;
    for(const e of entities){
      if(e.kind==='slider'&&e.effect==='villa-drive-gate'&&e.family){const group=this.pairedGates.get(e.family)??[];group.push(e);this.pairedGates.set(e.family,group);}
      const nearest=(fn:(x:Entity)=>boolean)=>entities.filter(x=>x!==e&&x.zone===e.zone&&fn(x)).sort((a,b)=>dist(e.position,a.position)-dist(e.position,b.position))[0];
      if(isWater(e)){
        const drain=nearest(isDrain);
        this.taps.set(e,drain&&dist(e.position,drain.position)<1.3?drain:undefined);
      }
      if(effect(e)==='remote'){
        const television=nearest(x=>x.kind==='screen');if(television)this.linked.set(e,television);
      }
    }
  }
  get state(){return this.scene.states;}
  resync(){
    this.seconds=0;this.moving.clear();this.timed.clear();this.warnings.clear();
    for(const e of this.scene.world.entities){
      const s=this.state[e.id];if(s.current!==s.value)this.moving.add(e);if(s.timer)this.timed.add(e);
    }
  }
  private offer(e:Entity,s:LiveState):Action[]{
    const fx=effect(e),active=!!s.value;
    const out:Action[]=[],pulse=['bell','intercom','doorbell','horn'].includes(fx);
    if(e.kind==='inspect')return out;
    if(fx==='table')out.push(action('move',s.value?'Kembalikan':'Geser'));
    else if(fx==='blanket')out.push(action('adjust',s.value?'Rapikan':'Singkap'));
    else if(isDoor(e))out.push(openTitle(e,s));
    else if(isSeat(e)){
      out.push(e.kind==='lie'?action('lie','Berbaring'):action('sit',fx==='car'?'Masuk':'Duduk'));
      if((fx==='lounger'||e.actions?.includes('lie'))&&e.kind!=='lie')out.push(action('lie','Berbaring'));
      if(fx==='lounger'&&e.kind==='lie')out.push(action('sit','Duduk'));
      if(e.travel)out.push(action('move',s.value?'Rapatkan':'Geser'));
    }else if(e.kind==='carry'){
      if(s.cookingOn&&s.timer)return out;
      out.push(action('grab','Ambil'));
      if(this.linked.has(e))out.push(action('remote','Kendalikan TV'));
      if(fx==='food')out.push(action('prepare','Siapkan'));
      if(fx==='soap')out.push(action('dispense','Pakai sabun'));
      if(fx==='skimmer')out.push(action('clean','Bersihkan'));
      if(fx==='kettle'){
        out.push(s.timer?action('stop','Hentikan'):action('start','Didihkan'));
        if(s.fill)out.push(action('pour','Tuang'));
      }
    }else if(e.kind==='pool'){
      out.push(this.walker.player.mode==='swim'?action('exit','Naik ke tepi'):action('enter','Berenang'));
    }else if(pulse)out.push(action('press',fx==='horn'?'Bunyikan':'Tekan'));
    else if(fx==='flush'||e.actions?.includes('flush'))out.push(action('flush','Siram'));
    else if(isDrain(e))out.push(openTitle(e,s));
    else if(fx==='soap')out.push(action('dispense','Pakai sabun'));
    else if(fx==='board')out.push(action('prepare','Siapkan bahan'));
    else if(cycleLength[fx])out.push(s.timer?action('stop','Hentikan'):action('start',fx==='coffee'?'Seduh kopi':'Mulai'));
    else out.push(action('toggle',active?'Matikan':'Nyalakan'));
    if(isDoor(e)&&s.current>.6&&(fx==='bin'||fx==='drawer')&&this.contents(e))out.push(action('retrieve','Ambil kembali'));
    if(isDoor(e)&&cycleLength[fx])out.push(s.timer?action('stop','Hentikan'):action('start','Mulai'));
    if(e.kind==='screen'){
      out.push(action('channel',fx==='computer'?'Ganti tampilan':'Ganti kanal'));
      if(fx!=='computer')out.push(action('volume','Volume'));
    }
    if(adjustable(e)){
      const temp=fx==='ac'||fx==='oven';
      out.push(action('adjust',temp?'Suhu '+s.temperature+' °C':e.kind==='dimmer'?'Redupkan':'Atur tingkat'));
    }
    if(fx==='ac')out.push(action('mode','Ganti mode'));
    if(fx==='hose')out.push(action('aim','Ubah arah'),action('water','Siram tanaman'));
    if(['oven','washer','microwave','dishwasher'].includes(fx)&&!s.timer)out.push(action('duration','Atur durasi'));
    if(fx==='clock')out.push(action('alarm','Atur alarm'));
    if(fx==='flush'&&e.travel)out.push(action('lift','Angkat dudukan'));
    return out;
  }
  private contents(e:Entity){
    return this.scene.world.entities.find(x=>x.kind==='carry'&&this.state[x.id].attachedTo===e.id);
  }
  actions(e:Entity|null):Action[]{
    if(this.walker.seat){
      const out=[action('stand',this.walker.seat.effect==='car'?'Keluar':'Bangun')];
      if(e&&e!==this.walker.seat&&!isSeat(e)&&e.kind!=='carry'&&e.kind!=='pool'){
        out.push(...this.offer(e,this.state[e.id]).filter(a=>a.id!=='retrieve'));
        out.push(action('inspect','Periksa'));
      }
      return out;
    }
    const held=this.handling.held;
    if(!e)return held?[action('place','Letakkan')]:[];
    const s=this.state[e.id],actions=this.offer(e,s);
    if(held){
      if(isDrink(held)&&isWater(e)){
        const fill=action('fill','Isi '+held.label.toLowerCase());
        if(s.value&&(this.state[held.id].fill??0)<1)actions.unshift(fill);
        else actions.push(fill);
      }
      if(effect(held)==='kettle'&&isDrink(e))actions.unshift(action('pour','Tuang dari ketel'));
      if(effect(e)==='bin'&&s.current>.6)actions.unshift(action('deposit','Masukkan'));
      if(effect(e)==='drawer'&&s.current>.6)actions.unshift(action('place','Taruh di laci'));
      if(effect(held)==='food'&&effect(e)==='cooktop')actions.unshift(action('cook','Masak '+held.label));
      if(effect(held)==='remote'&&e.kind==='screen')actions.unshift(action('channel','Ganti kanal'));
      const unavailable=new Set(['grab','sit','lie','enter','retrieve']);
      for(let i=actions.length-1;i>=0;i--)if(unavailable.has(actions[i].id))actions.splice(i,1);
      if(!isDoor(e)&&!isWater(e)&&!['screen','appliance','light','dimmer'].includes(e.kind))actions.unshift(action('place','Letakkan '+held.label));
      else actions.push(action('place','Letakkan '+held.label));
    }
    actions.push(action('inspect','Periksa'));
    return actions.filter((a,i)=>actions.findIndex(b=>a.id===b.id)===i);
  }
  private gatePair(e:Entity):Entity[]|undefined{
    const group=e.effect==='villa-drive-gate'&&e.family?this.pairedGates.get(e.family):undefined;
    return group?.length===2?group:undefined;
  }
  private set(e:Entity,value:number){
    for(const panel of this.gatePair(e)??[e]){const s=this.state[panel.id];s.value=clamp(value,0,1);this.moving.add(panel);}
  }
  /** Both panels use one progress value and commit only if the entire swept
   * candidate is clear. No frame may leave one side closed and the other open. */
  private stepGatePair(pair:Entity[],dt:number){
    const first=this.state[pair[0].id],old=first.current,target=first.value;
    const next=old+clamp(target-old,-dt*.83,dt*.83);
    const boxes=pair.map(e=>this.scene.nextBoxes(e,{...this.state[e.id],current:next,value:target}));
    const hit=boxes.some((set,i)=>set.some(b=>b.piece.collider&&b.intersects(this.walker.player.position,this.walker.height,RADIUS-.001))||this.handling.obstructed(pair[i],set)||this.vehicleObstructed(set));
    if(hit){
      const reverse=target>.5?0:1;
      for(const e of pair){this.state[e.id].current=old;this.state[e.id].value=reverse;}
      const e=pair[0];if((this.warnings.get(e.id)??-1)<this.seconds){this.emit({ok:false,id:e.id,verb:'obstructed',message:'Gerbang terhalang. Mundur sedikit.',sound:'blocked',position:this.scene.point(e)});this.warnings.set(e.id,this.seconds+1);}
    }else for(let i=0;i<pair.length;i++){
      const e=pair[i],s=this.state[e.id];s.current=next;s.value=target;this.scene.update(e,boxes[i]);this.handling.changed(e,next-old);
      if(Math.abs(target-next)<1e-6){s.current=target;this.moving.delete(e);}
    }
  }
  private start(e:Entity){
    const s=this.state[e.id],fx=effect(e);
    if(!isDoor(e))this.set(e,1);
    s.timer=['oven','washer','microwave','dishwasher'].includes(fx)&&s.updated?s.updated:cycleLength[fx]??1;s.finished=false;s.activity='Berjalan';
    this.timed.add(e);
  }
  act(e:Entity,verb:string,env:Environment):ActionResult{
    const s=this.state[e.id],fx=effect(e),held=this.handling.held;
    const done=(message:string,sound=soundFor(e,!!s.value)):ActionResult=>({id:e.id,verb,ok:true,message,sound,position:[...this.scene.point(e)]});
    const blocked=(message:string):ActionResult=>({ok:false,verb,id:e.id,message,sound:'blocked'});
    switch(verb){
      case 'inspect':{
        const text=[e.detail||e.label];
        if(s.timer)text.push(Math.ceil(s.timer)+' dtk tersisa');
        else if(s.activity)text.push(s.activity);
        if(s.fill!=null)text.push('Isi '+Math.round(s.fill*100)+'%');
        if(s.temperature)text.push(s.temperature+' °C');
        if(isDoor(e))text.push(s.value?'Terbuka':'Tertutup');
        return done(text.join(' · '),'ui');
      }
      case 'grab':return s.cookingOn&&s.timer?blocked('Hentikan kompor terlebih dahulu.'):this.handling.grab(e);
      case 'lie':case 'sit':
        if(held)return blocked('Letakkan barang dulu.');
        this.walker.sit(e,verb==='lie');return done(verb==='lie'?'Berbaring':'Duduk','seat');
      case 'move':
        this.set(e,s.value?0:1);
        return done(fx==='table'?(s.value?'Meja digeser.':'Meja dikembalikan.'):(s.value?'Kursi digeser.':'Kursi dirapatkan.'),'seat');
      case 'open':case 'close':{
        if(s.timer&&verb==='open')return blocked('Hentikan siklus dulu.');
        const open=verb==='open';this.set(e,open?1:0);
        return done((open?'Membuka ':'Menutup ')+e.label.toLowerCase()+'.');
      }
      case 'toggle':{
        this.set(e,s.value?0:e.kind==='dimmer'?(s.level||1):1);s.activity=s.value?'Menyala':'Mati';
        return done(e.label+(s.value?' dinyalakan.':' dimatikan.'));
      }
      case 'press':case 'flush':case 'dispense':
        this.start(e);return done(verb==='flush'?'Air mengalir.':verb==='dispense'?'Sabun dikeluarkan.':fx==='horn'?'Klakson berbunyi.':'Bel berbunyi.');
      case 'start':
        if(isDoor(e)&&s.value)return blocked('Tutup pintunya dulu.');
        if(fx==='kettle'&&!s.fill)return blocked('Isi ketel di keran dulu.');
        this.start(e);return done(e.label+' · '+Math.ceil(s.timer!)+' detik.','appliance');
      case 'stop':
        if(!isDoor(e))this.set(e,0);
        s.timer=0;s.activity='Dihentikan';this.timed.delete(e);
        if(fx==='cooktop')for(const ingredient of this.timed){const food=this.state[ingredient.id];if(food.cookingOn===e.id){food.timer=0;food.finished=false;food.activity='Siap dimasak';delete food.cookingOn;this.timed.delete(ingredient);}}
        return done('Siklus dihentikan.','switch');
      case 'duration':{
        const base=cycleLength[fx]??10;
        s.updated=s.updated===base*2?base/2:s.updated===base/2?base:base*2;
        return done('Durasi '+s.updated+' detik.','switch');
      }
      case 'channel':case 'remote':{
        const tvEntity=this.linked.get(e)??e,ts=this.state[tvEntity.id];
        ts.channel=((ts.channel??0)+1)%3;this.set(tvEntity,1);
        ts.activity=(effect(tvEntity)==='computer'?desk:tv)[ts.channel];
        return done(ts.activity,'screen');
      }
      case 'volume':
        s.level=s.level!>=.99?0:(s.level??.5)+.25;
        return done('Volume '+Math.round(s.level*100)+'%.','switch');
      case 'aim':{
        s.channel=((s.channel??0)+1)%3;this.set(e,s.level||1);
        return done('Arah air: '+['tengah','kiri','kanan'][s.channel]+'.','water');
      }
      case 'water':{
        this.set(e,s.level||1);s.updated=(s.updated??0)+1;s.activity='Tanaman disiram';
        return done('Menyiram tanaman.','water');
      }
      case 'adjust':{
        if(fx==='blanket'){
          this.set(e,s.value?0:1);s.level=s.value;return done(s.value?'Selimut disingkap.':'Selimut dirapikan.','curtain');
        }
        if(fx==='oven'||fx==='ac'){
          const temp=s.temperature??(fx==='ac'?24:180);
          s.temperature=fx==='ac'?(temp>=28?18:temp+1):(temp>=220?140:temp+20);
          return done('Suhu '+s.temperature+' °C.','switch');
        }
        s.level=(s.level??1)<=.25?1:Math.max(.25,(s.level??1)-.25);
        if(!isDoor(e)&&(!cycleLength[fx]||s.timer))this.set(e,s.level);
        return done('Tingkat '+Math.round(s.level*100)+'%.','switch');
      }
      case 'mode':
        s.channel=((s.channel??0)+1)%3;s.activity=['Sejuk','Kering','Kipas'][s.channel];
        return done('Mode '+s.activity.toLowerCase()+'.','switch');
      case 'fill':
        if(!held||!isDrink(held))return blocked('Ambil gelas dulu.');
        if(!s.value)return blocked('Nyalakan air dulu.');
        if((this.state[held.id].fill??0)>=1)return blocked('Sudah penuh.');
        this.state[held.id].fill=1;return done(held.label+' terisi.','water');
      case 'cook':
        if(!held||effect(held)!=='food')return blocked('Ambil bahan dulu.');
        if(s.timer)return blocked('Selesaikan atau hentikan siklus kompor dulu.');
        // Do not activate heat or a food timer until the actual held ingredient
        // has been successfully placed on a reachable, clear cooking surface.
        const placement=this.handling.release('place',e,true);
        if(!placement.ok)return blocked(placement.message||'Tidak ada tempat aman di kompor.');
        this.start(e);this.state[held.id].activity='Dimasak';this.state[held.id].timer=s.timer;this.state[held.id].cookingOn=e.id;this.state[held.id].finished=false;
        this.timed.add(held);
        return done('Memasak · '+Math.ceil(s.timer!)+' detik.','appliance');
      case 'prepare':{
        let ingredient=e;
        if(fx==='board'){
          const nearby=this.scene.world.entities.find(x=>effect(x)==='food'&&dist(this.scene.point(x),e.position)<.48&&this.state[x.id].activity!=='Siap dimasak');
          if(held&&effect(held)==='food')ingredient=held;
          else if(nearby)ingredient=nearby;
          else return blocked('Bawa bahan ke talenan dulu.');
        }
        const food=this.state[ingredient.id];
        if(food.timer||food.activity==='Matang')return blocked('Bahan sudah dimasak.');
        food.activity='Siap dimasak';food.finished=true;
        if(fx==='board'){s.activity=ingredient.label+' siap dimasak';s.finished=true;}
        return done(ingredient.label+' siap dimasak.','carry');
      }
      case 'pour':{
        const kettle=held&&effect(held)==='kettle'?held:e;
        const k=this.state[kettle.id];
        if(!k.fill)return blocked('Ketel kosong.');
        if(k.timer)return blocked('Tunggu sampai selesai.');
        const recipient=kettle!==e?e:this.scene.world.entities.find(x=>x!==e&&effect(x)==='drink'&&dist(this.scene.point(x),this.scene.point(kettle))<1.2&&(this.state[x.id].fill??0)<1);
        if(!recipient)return blocked('Dekatkan ketel ke gelas.');
        const cup=this.state[recipient.id];
        if((cup.fill??0)>=1)return blocked('Gelas sudah penuh.');
        const amount=Math.min(k.fill,(1-(cup.fill??0))/4);
        k.fill-=amount;cup.fill=clamp((cup.fill??0)+amount*4,0,1);
        cup.activity=k.finished?'Air panas':'Air minum';
        return done(recipient.label+' terisi.','water');
      }
      case 'deposit':{
        if(!held||s.current<.6)return blocked('Buka penutupnya dulu.');
        if(this.contents(e))return blocked('Wadah sudah berisi.');
        const boxes=this.scene.boxes.get(held.id)!;
        const pos=this.scene.point(held);
        if(boxes.some(b=>[0,2].some(i=>Math.max(b.max[i]-pos[i],pos[i]-b.min[i])>.16)))return blocked('Benda ini terlalu besar.');
        const receptacle=e.pivot??e.position;
        const item=this.state[held.id];
        item.position=[e.position[0],receptacle[1]-.20,(e.position[2]+receptacle[2])*.5];
        item.attachedTo=e.id;s.activity='Berisi '+held.label.toLowerCase();s.updated=(s.updated??0)+1;
        this.handling.held=null;this.scene.update(held);return done(s.activity+'.','drop');
      }
      case 'retrieve':{
        const item=this.contents(e);
        if(!item||s.current<.6)return blocked('Wadah tidak bisa dijangkau.');
        const result=this.handling.grab(item);if(result.ok)delete s.activity;return result;
      }
      case 'clean':s.activity='Bersih';s.updated=(s.updated??0)+1;return done('Daun diangkat dari air.','water');
      case 'alarm':s.channel=((s.channel??5)+1)%24;s.activity='Alarm '+String(s.channel).padStart(2,'0')+':00';this.set(e,1);return done(s.activity,'switch');
      case 'lift':this.set(e,s.value?0:1);return done(s.value?'Dudukan diangkat.':'Dudukan diturunkan.');
      case 'enter':case 'exit':{
        const p=this.walker.player.position,inside=verb==='enter';
        const active=this.scene.poolAt(p[0],p[2]);
        const selected=poolsOf(this.scene.world).find(pool=>(pool.zone??'EXT_POOL')===e.zone);
        const pool=inside?selected:active;
        if(!pool||(!inside&&selected!==pool))return blocked('Kolam tidak tersedia di posisi ini.');
        const steps=e.family===(pool.zone??'EXT_POOL')+'-01';
        // Prefer the closest accessible coping, not a teleport across the pool.
        const edges:V3[]=[[pool.min[0]-.54,0,p[2]],[p[0],0,pool.min[2]-.54],[p[0],0,pool.max[2]+.54],pool.exit];
        const exit=steps?pool.exit:edges.sort((a,b)=>dist(p,a)-dist(p,b)).find(v=>this.walker.safe(v))??pool.exit;
        const point:V3=inside?[clamp(p[0],pool.min[0]+.48,pool.max[0]-.48),pool.min[1],clamp(p[2],pool.min[2]+.48,pool.max[2]-.48)]:exit;
        if(inside&&steps){
          if((pool.id??'pool')==='pool'){
            point[0]=clamp(pool.max[0]-1.96,pool.min[0]+.35,pool.max[0]-.35);
            point[2]=pool.exit[2];
          }else{
            point[0]=clamp(e.position[0],pool.min[0]+.48,pool.max[0]-.48);
            point[2]=clamp(e.position[2],pool.min[2]+.48,pool.max[2]-.48);
          }
        }
        if(!this.walker.warp(point,this.walker.player.yaw,this.walker.player.pitch))return blocked('Tepi terhalang. Coba dari sisi lain.');
        return done(inside?'Berenang · tahan C untuk menyelam':'Naik ke tepi kolam.','splash');
      }
    }
    return blocked('Aksi tidak tersedia.');
  }
  tick(dt:number,env:Environment){
    this.seconds+=dt;
    if(env.running){
      const previous=Math.floor(env.hour);env.hour=(env.hour+dt/60)%24;
      if(previous!==Math.floor(env.hour))for(const e of this.scene.world.entities){
        const s=this.state[e.id];
        if(effect(e)==='clock'&&s.value&&s.channel===Math.floor(env.hour))this.emit({ok:true,verb:'alarm',id:e.id,message:'Alarm berbunyi.',sound:'bell',position:e.position});
      }
    }
    const handledGates=new Set<Entity>();
    for(const e of this.moving){
      const pair=this.gatePair(e);if(pair){if(!handledGates.has(e)){for(const panel of pair)handledGates.add(panel);this.stepGatePair(pair,dt);}continue;}
      const s=this.state[e.id],old=s.current;
      const speed=e.kind==='curtain'?.80:isDoor(e)?((e.family??'').startsWith('EXT_')?.83:1.68):6;
      s.current=old+clamp(s.value-old,-dt*speed,dt*speed);
      if(motion(e)){
        const boxes=this.scene.nextBoxes(e,s);
        const hit=boxes.some(b=>b.piece.collider&&b.intersects(this.walker.player.position,this.walker.height,RADIUS-.001));
        if(hit||this.handling.obstructed(e,boxes)||this.vehicleObstructed(boxes)){
          s.current=old;s.value=s.value>.5?0:1;
          if((this.warnings.get(e.id)??-1)<this.seconds){
            this.emit({ok:false,id:e.id,verb:'obstructed',message:'Jalur terhalang. Mundur sedikit.',sound:'blocked',position:this.scene.point(e)});
            this.warnings.set(e.id,this.seconds+1);
          }
        }else{this.scene.update(e,boxes);this.handling.changed(e,s.current-old);}
      }
      if(Math.abs(s.value-s.current)<1e-6){s.current=s.value;this.moving.delete(e);}
    }
    for(const e of this.timed){
      const s=this.state[e.id],fx=effect(e);
      s.timer=Math.max(0,(s.timer??0)-dt);
      if(s.timer>1e-6)continue;
      s.timer=0;s.finished=true;delete s.cookingOn;this.timed.delete(e);
      if(!isDoor(e))this.set(e,0);
      s.activity=fx==='food'?'Matang':stages[fx]??'Selesai';
      if(fx==='coffee'){
        const cup=this.scene.world.entities.find(x=>effect(x)==='drink'&&dist(this.scene.point(x),e.position)<.46);
        if(cup){this.state[cup.id].fill=1;this.state[cup.id].activity='Kopi hangat';}
      }
      if(stages[fx]&&fx!=='flush'&&dist(e.position,this.walker.eye)<7)this.emit({ok:true,verb:'done',id:e.id,message:s.activity+'.',sound:'done',position:e.position});
    }
    for(const [e,drain] of this.taps){
      const s=this.state[e.id],d=drain?this.state[drain.id]:undefined;
      const water=clamp((s.fill??0)+(s.current*(e.zone==='L2_BATH'?.055:.11)-(d?d.current*.22:.17))*dt,0,1);
      s.fill=water;if(d)d.fill=water;
    }
  }
}
