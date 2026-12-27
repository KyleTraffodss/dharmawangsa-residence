import type { Piece, V3 } from '../contract.ts';

export type GroundRect=readonly [number,number,number,number];
const close=(a:number,b:number)=>Math.abs(a-b)<1e-5;
/** Remove only known occluded/duplicated render faces of a rectangular slab.
 * Its authored position, size, support, role and collider stay authoritative.
 * The tiled inner pool wall owns the exposed in-water face; the surrounding
 * grass/wood slabs must not draw another face on exactly that plane. A top
 * mask is permitted only where another authored floor/deck covers that area.
 */
export function trimGroundFaces(piece:Piece,inward?:GroundRect,topMasks:readonly GroundRect[]=[]):Piece{
 const [x,y,z]=piece.position,[w,h,d]=piece.size;
 const x1=x-w/2,x2=x+w/2,y1=y-h/2,y2=y+h/2,z1=z-d/2,z2=z+d/2;
 const vertices:V3[]=[],faces:number[][]=[];
 function quad(a:V3,b:V3,c:V3,d:V3){
  const i=vertices.length;
  for(const p of [a,b,c,d])vertices.push([p[0]-x,p[1]-y,p[2]-z]);
  faces.push([i,i+1,i+2,i+3]);
 }
 function subtract(r:GroundRect,m:GroundRect):GroundRect[]{
  const [a,b,c,d]=r,l=Math.max(a,m[0]),u=Math.min(b,m[1]),n=Math.max(c,m[2]),f=Math.min(d,m[3]);
  if(l>=u-1e-6||n>=f-1e-6)return [r];
  return ([[a,l,c,d],[u,b,c,d],[l,u,c,n],[l,u,f,d]] as GroundRect[]).filter(q=>q[1]-q[0]>1e-6&&q[3]-q[2]>1e-6);
 }
 function intervals(a:number,b:number,cut?:readonly [number,number]):[number,number][]{
  if(!cut)return [[a,b]];
  const l=Math.max(a,cut[0]),r=Math.min(b,cut[1]);
  if(l>=r-1e-6)return [[a,b]];
  return ([[a,l],[r,b]] as [number,number][]).filter(q=>q[1]-q[0]>1e-6);
 }
 const basin=inward;
 const xneg=basin&&close(x1,basin[1])?[basin[2],basin[3]] as const:undefined;
 const xpos=basin&&close(x2,basin[0])?[basin[2],basin[3]] as const:undefined;
 const zneg=basin&&close(z1,basin[3])?[basin[0],basin[1]] as const:undefined;
 const zpos=basin&&close(z2,basin[2])?[basin[0],basin[1]] as const:undefined;
 let top:GroundRect[]=[[x1,x2,z1,z2]];
 for(const mask of topMasks)top=top.flatMap(r=>subtract(r,mask));
 for(const [a,b,c,d] of top)quad([a,y2,c],[a,y2,d],[b,y2,d],[b,y2,c]);
 quad([x1,y1,z1],[x2,y1,z1],[x2,y1,z2],[x1,y1,z2]);
 for(const [a,b] of intervals(z1,z2,xneg))quad([x1,y1,a],[x1,y1,b],[x1,y2,b],[x1,y2,a]);
 for(const [a,b] of intervals(z1,z2,xpos))quad([x2,y1,a],[x2,y2,a],[x2,y2,b],[x2,y1,b]);
 for(const [a,b] of intervals(x1,x2,zneg))quad([a,y1,z1],[a,y2,z1],[b,y2,z1],[b,y1,z1]);
 for(const [a,b] of intervals(x1,x2,zpos))quad([a,y1,z2],[b,y1,z2],[b,y2,z2],[a,y2,z2]);
 piece.shape='mesh';piece.vertices=vertices;piece.faces=faces;
 return piece;
}
