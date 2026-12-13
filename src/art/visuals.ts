import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Environment, ObjectState, Quality, World } from '../contract.ts';
import { surfaces, palette, splitCircuits } from './visuals/surfaces.ts';
import { atmosphere } from './visuals/atmosphere.ts';
import { makePool } from './visuals/water.ts';
import { furnishPatio } from './visuals/patio.ts';
import { furnishMotorcourt } from './visuals/motorcourt.ts';
import { devices } from './visuals/devices.ts';
import { finish } from './visuals/finish.ts';
import { landscapeGeometry, planting } from './visuals/planting.ts';
export { mapSurface } from './visuals/surfaces.ts';

export function buildLandscape(world:World){
  Object.assign(world.palette,palette);
  furnishPatio(world);
  landscapeGeometry(world);
  furnishMotorcourt(world);
  const pool=world.pool;
  if(pool){
    const [x,,z]=pool.min,[u,,v]=pool.max;
    world.pieces.push({
      id:'garden.water.skim',zone:'EXT_POOL',material:'poolFallbackWater',role:'FUNCTIONAL',parent:'pool.swim',
      position:[(x+u)/2,pool.surface-.003,(z+v)/2],size:[u-x,.006,v-z],collider:false,
    });
    const steps=world.pieces.filter(p=>p.zone==='EXT_POOL'&&/\.(pool-grab|pool-post|submerged-step|pool-nosing)\./.test(p.id));
    for(const p of steps){p.parent='pool.steps';p.role='FUNCTIONAL';}
    if(steps.length)world.entities.push({
      id:'pool.steps',zone:'EXT_POOL',kind:'pool',family:'EXT_POOL-01',label:'Tangga kolam',
      pieces:steps.map(p=>p.id),position:[u-.35,pool.surface+.24,(z+v)/2],
      exit:pool.exit,detail:'Tujuh pijakan terendam. Pegangan berada di sisi timur kolam.',
    });
    world.entities.push({
      id:'pool.swim',zone:'EXT_POOL',kind:'pool',family:'EXT_POOL-02',label:'Kolam renang',
      pieces:['garden.water.skim'],position:[(x+u)/2,pool.surface,(z+v)/2],
      exit:pool.exit,detail:'Berenang ke tepi untuk keluar. Dari permukaan, tahan tombol merunduk untuk menyelam.',
    });
  }
  splitCircuits(world);
}

export function setupVisuals(scene:Scene,renderer:WebGLRenderer|null,world:World){
  const materials=surfaces(world,renderer),weather=atmosphere(scene,renderer,world);
  const pool=world.pool?makePool(scene,renderer,world.pool):null;
  const trees=planting(scene,materials.materials);
  const home=devices(scene,world,materials.materials);
  const details=finish(scene,world);
  let time=0;
  return {
    materials:materials.materials,ready:materials.ready,
    update(environment:Environment,dt:number,camera:PerspectiveCamera,quality:Quality,states?:Record<string,ObjectState>){
      dt=Math.max(0,Math.min(.1,dt));time+=dt;
      const {wet,downpour,day,sun}=weather.update(environment,dt,time,camera,quality,states);
      materials.update(wet,states);
      trees.update(time,downpour,quality);
      home.update(time,dt,environment,camera,states);
      details.update(states);
      if(pool?.update(time,day,downpour,sun,camera,quality,states))weather.underwater();
    },
    dispose(){pool?.dispose();trees.dispose();home.dispose();details.dispose();weather.dispose();materials.dispose();}
  };
}
