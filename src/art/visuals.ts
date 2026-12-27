import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Environment, GraphicsOverrides, ObjectState, Quality, World } from '../contract.ts';
import { poolsOf } from '../contract.ts';
import { surfaces, palette, splitCircuits } from './visuals/surfaces.ts';
import { atmosphere } from './visuals/atmosphere.ts';
import { makePool } from './visuals/water.ts';
import { furnishPatio } from './visuals/patio.ts';
import { furnishMotorcourt } from './visuals/motorcourt.ts';
import { devices } from './visuals/devices.ts';
import { finish } from './visuals/finish.ts';
import { setupEstateLife } from './visuals/estate-life.ts';
import { setupEstateGreen } from './visuals/estate-green.ts';
import { setupEstateContext } from './visuals/estate-context.ts';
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
  const pools=poolsOf(world).map(config=>({config,visual:makePool(scene,renderer,config)}));
  const trees=planting(scene,materials.materials);
  const home=devices(scene,world,materials.materials);
  const details=finish(scene,world);
  const estateLife=setupEstateLife(scene);
  const estateGreen=setupEstateGreen(scene);
  const estateContext=setupEstateContext(scene);
  let disposed=false;
  let time=0;
  return {
    materials:materials.materials,ready:materials.ready,
    update(environment:Environment,dt:number,camera:PerspectiveCamera,quality:Quality,states?:Record<string,ObjectState>,graphics?:GraphicsOverrides){
      dt=Math.max(0,Math.min(.1,dt));time+=dt;
      const {wet,downpour,day,sun}=weather.update(environment,dt,time,camera,quality,states,graphics);
      materials.update(wet,states);
      trees.update(time,downpour,quality);
      home.update(time,dt,environment,camera,states);
      details.update(states);
      estateLife.update(camera,quality,graphics?.enabled?graphics.lodDistance:undefined);
      estateGreen.update(camera,quality,time,.35+.65*downpour,graphics?.enabled?graphics.lodDistance:undefined);
      estateContext.update(camera,quality,graphics?.enabled?graphics.lodDistance:undefined);
      // A single nearby pool may refresh its reflection texture per render.
      let nearest=-1,distance=Infinity;
      for(let i=0;i<pools.length;i++){
        const p=pools[i].config;
        const d=(camera.position.x-(p.min[0]+p.max[0])*.5)**2+
          (camera.position.y-p.surface)**2+(camera.position.z-(p.min[2]+p.max[2])*.5)**2;
        if(d<distance){distance=d;nearest=i;}
      }
      let submerged=false;
      for(let i=0;i<pools.length;i++){
        if(pools[i].visual.update(time,day,downpour,sun,camera,quality,states,i===nearest,graphics))submerged=true;
      }
      if(submerged)weather.underwater();
    },
    dispose(){if(disposed)return;disposed=true;for(const p of pools)p.visual.dispose();trees.dispose();home.dispose();details.dispose();estateLife.dispose();estateGreen.dispose();estateContext.dispose();weather.dispose();materials.dispose();}
  };
}
