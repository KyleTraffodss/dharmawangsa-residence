import type { V3 } from '../../contract.ts';
import type { HomeKit } from '../estate-homes/kit.ts';
import type { EstateDetailLot } from './layout.ts';

/** Furnishing-scale details mounted on the authored counters, nightstands,
 * bedding and walls. No new walk blockers or moving-object aliases. Reuse
 * the existing palette so Low batching remains stable; paired plans vary
 * their trim and textile treatments without moving required furniture. */
export function buildInteriorFinish(kit:HomeKit,lot:EstateDetailLot):void {
  const warm=lot.seed%2===1, cloth=warm?'estate.occupancy.linen':'estate.occupancy.flax';
  const metal=warm?'bronze':'aFrame', accent=warm?'aTimber':'walnut';
  const b=(tag:string,room:string,p:V3,size:V3,m:string)=>
    kit.box('detail-interior-'+tag,'VILLA_'+lot.id+'_'+room.toUpperCase(),p,size,m);
  const book=(room:string,x:number,y:number,z:number)=>{
    b('book-cover-bottom',room,[x,y+.004,z],[.24,.008,.17],accent);
    b('book-cover-top',room,[x,y+.032,z],[.24,.008,.17],accent);
    b('book-pages',room,[x,y+.019,z+.002],[.228,.023,.159],'white');
    b('book-spine',room,[x-.112,y+.018,z],[.016,.037,.166],metal);
  };
  const lamp=(room:string,x:number,y:number,z:number)=>{
    b('lamp-foot',room,[x,y+.021,z],[.18,.042,.18],metal);
    b('lamp-stem',room,[x,y+.135,z],[.036,.186,.036],metal);
    b('lamp-shade',room,[x,y+.27,z],[.23,.17,.23],cloth);
    b('lamp-diffuser',room,[x,y+.188,z],[.15,.006,.15],'estate.occupancy.diffuser');
  };
  const tray=(room:string,x:number,y:number,z:number)=>{
    b('tray',room,[x,y+.014,z],[.27,.028,.20],'aStone');
    b('tray-edge-left',room,[x-.121,y+.045,z],[.027,.034,.20],accent);
    b('tray-edge-right',room,[x+.121,y+.045,z],[.027,.034,.20],accent);
    b('tray-edge-front',room,[x,y+.045,z+.088],[.216,.034,.024],accent);
    b('tray-edge-back',room,[x,y+.045,z-.088],[.216,.034,.024],accent);
  };
  const faucetZ=(room:string,x:number,y:number,z:number)=> {
    b('tap-foot',room,[x,y+.016,z],[.084,.032,.084],metal);
    b('tap-stem',room,[x,y+.13,z],[.035,.22,.035],metal);
    b('tap-spout',room,[x,y+.242,z+.086],[.036,.035,.172],metal);
    b('tap-outlet',room,[x,y+.215,z+.16],[.036,.05,.036],metal);
    b('tap-handle',room,[x+.067,y+.115,z],[.13,.028,.028],metal);
  };
  const basin=(room:string,x:number,y:number,z:number)=>{
    // Countertop inset appearance: rim surrounds dark recess, not a solid
    // raised block at the centre; maximum height above counter is 65 mm.
    b('basin-floor',room,[x,y+.009,z],[.37,.018,.29],'white');
    for(const [i,dx] of [-.174,.174].entries())
      b('basin-rim-side-'+i,room,[x+dx,y+.033,z],[.023,.066,.29],'white');
    for(const [i,dz] of [-.133,.133].entries())
      b('basin-rim-end-'+i,room,[x,y+.033,z+dz],[.325,.066,.023],'white');
    b('basin-drain',room,[x,y+.020,z],[.052,.004,.052],metal);
  };
  const bedding=(room:string,x:number,y:number,z:number,w:number)=>{
    b('woven-throw',room,[x,y+.025,z],[w,.05,.49],cloth);
    b('woven-throw-border',room,[x,y+.053,z+.18],[w-.04,.006,.045],accent);
  };
  const dining=(room:string,x:number,y:number,z:number,w:number)=>{
    b('table-runner',room,[x,y+.006,z],[w,.012,.25],cloth);
    b('table-vessel-foot',room,[x,y+.023,z],[.105,.022,.105],metal);
    b('table-vessel-body',room,[x,y+.074,z],[.12,.085,.12],'white');
    b('table-vessel-neck',room,[x,y+.127,z],[.07,.027,.07],'white');
  };
  const shower=(room:string,x:number,z:number,axis:'x'|'z')=>{
    if(axis==='x'){
      b('shower-arm',room,[x-.115,2.48,z],[.23,.035,.035],metal);
      b('shower-head',room,[x-.22,2.456,z],[.19,.026,.19],metal);
      b('shower-controls',room,[x-.027,1.19,z],[.054,.125,.18],metal);
    } else {
      b('shower-arm',room,[x,2.48,z+.115],[.035,.035,.23],metal);
      b('shower-head',room,[x,2.456,z+.22],[.19,.026,.19],metal);
      b('shower-controls',room,[x,1.19,z+.027],[.18,.125,.054],metal);
    }
  };
  if(lot.type==='A'){
    book('living',-3.47,.69,-.48);tray('living',-3.16,.69,-.09);
    dining('living',3.45,.855,-.10,1.78);
    faucetZ('kitchen',1.40,1.01,-8.737);
    b('cooktop','kitchen',[2.39,1.025,-8.44],[.61,.03,.47],'dark');
    b('cooktop-ring-1','kitchen',[2.22,1.043,-8.44],[.17,.006,.17],metal);
    b('cooktop-ring-2','kitchen',[2.55,1.043,-8.44],[.17,.006,.17],metal);
    for(let i=0;i<3;i++)b('lower-pull-'+i,'kitchen',[1.23+i*.67,.76,-8.058],[.22,.033,.045],metal);
    bedding('bedroom',-4.15,.82,-6.90,1.91);
    lamp('bedroom',-2.80,.70,-8.53);
    for(const z of [-6.63,-5.62])b('wardrobe-pull-'+z,'bedroom',[-.225,1.24,z],[.05,.33,.04],metal);
    basin('bath',3.70,.91,-6.12);
    // Side-mounted tap follows the actual vanity and mirror normal (+X).
    b('vanity-tap-stem','bath',[3.43,1.04,-6.12],[.036,.25,.036],metal);
    b('vanity-tap-arm','bath',[3.54,1.166,-6.12],[.22,.032,.032],metal);
    b('vanity-tap-outlet','bath',[3.63,1.14,-6.12],[.032,.052,.032],metal);
    shower('bath',5.80,-7.96,'x');
    b('toilet-flush','bath',[5.25,.908,-5.36],[.08,.026,.068],metal);
  }else if(lot.type==='B'){
    book('living',-4.05,.65,-4.98);tray('living',-3.50,.65,-4.98);
    dining('dining',4.10,.87,.38,.91);
    bedding('suite',-4.15,.63,-.10,1.75);
    // Existing B bedside light already occupies the nightstand; add textile
    // and cabinet door pulls instead of stacking a second fixture.
    for(const z of [-2.13,-1.31])b('suite-wardrobe-pull-'+z,'suite',[-4.975,1.14,z],[.055,.30,.04],metal);
    b('washer-controls','service',[-5.12,.84,-8.085],[.31,.035,.043],metal);
    b('washer-display','service',[-5.19,.84,-8.059],[.095,.021,.009],'dark');
  }else{
    book('living',-3.92,.62,-2.43);tray('living',-3.22,.62,-2.41);
    dining('kitchen',0,.90,-5.20,1.35);
    b('cutting-board','service',[.10,1.065,-8.55],[.46,.03,.31],accent);
    b('spice-tray','service',[-.59,1.075,-8.58],[.29,.05,.28],'aStone');
    for(let i=0;i<3;i++)b('spice-jar-'+i,'service',[-.68+i*.085,1.155,-8.58],[.065,.11,.07],i%2?'white':metal);
    lamp('bedroom',5.12,.69,-8.42);
    for(const z of [-4.77,-4.09])b('wardrobe-pull-'+z,'bedroom',[3.018,1.26,z],[.046,.33,.034],metal);
    basin('bath',-4.80,1.29,-8.25);
    faucetZ('bath',-4.80,1.29,-8.50);
    shower('bath',-3.86,-8.94,'z');
    b('toilet-cistern','bath',[-2.9,.82,-8.35],[.42,.26,.14],'white');
    b('toilet-flush','bath',[-2.9,.962,-8.35],[.082,.024,.072],metal);
  }
}