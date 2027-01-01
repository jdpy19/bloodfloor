// BF-ENGINE. Check the topology of the submitted survey on its 0.001 ft
// exchange grid. Never snap an off-grid corner or clip a submitted triangle.
// Integer products can exceed binary64 precision near the worksheet limits.
const units=n=>Math.round(1000*n);
const onGrid=n=>units(n)/1000===n;
const point=(x,y)=>({x:BigInt(units(x)),y:BigInt(units(y))});
const side=(a,b,p)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);

// Boundary contact is permitted. A segment enters the open triangle iff
// the projections overlap strictly on its normal and all three edge normals.
// This catches a concave indentation even when all three corners are inside.
function enters(u,v,vertices,edges,sign){
  const sides=vertices.map(p=>side(u,v,p));
  return sides.some(n=>n<0n)&&sides.some(n=>n>0n)&&
    edges.every(([a,b])=>side(a,b,u)*sign>0n||side(a,b,v)*sign>0n);
}

function contained(vertices,edges,ring){
  const [a,b,c]=vertices;
  const sign=side(a,b,c)>0n?1n:-1n;
  // With no parcel edge in the interior, the entire open triangle lies
  // on the same side of the ring as its centroid. Scale by three to avoid
  // division. Count ray crossings with a half-open vertical interval.
  const x=a.x+b.x+c.x,y=a.y+b.y+c.y;
  let inside=false;
  for(const [i,u] of ring.entries()){
    const v=ring[(i+1)%ring.length];
    if(enters(u,v,vertices,edges,sign))return false;
    if((3n*u.y>y)!==(3n*v.y>y)){
      const cross=(v.x-u.x)*(y-3n*u.y)-(v.y-u.y)*(x-3n*u.x);
      if((cross>0n)===(v.y>u.y))inside=!inside;
    }
  }
  return inside;
}

// Blood has already screened incomplete, degenerate and overlapping rows.
// Return the first inconsistent triangle for repair, preserving the source.
export function meshConflict(rows,site){
  if(!site.valid||!site.poly.every(pair=>pair.every(onGrid)))
    return {id:rows[0].id,detail:'Use a valid parcel with corners on the 0.001 ft grid.'};
  const ring=site.poly.map(([x,y])=>point(x,y)),nodes=new Map(),edges=[];
  for(const row of rows){
    const {id}=row,vertices=[];
    for(const key of ['A','B','C']){
      const x=row['x'+key],y=row['y'+key],z=row['z'+key],f=row['f'+key];
      if(!onGrid(x)||!onGrid(y))return {id,detail:'Use horizontal coordinates on the 0.001 ft grid.'};
      const location=x+','+y,old=nodes.get(location);
      if(old&&(old.z!==z||old.f!==f))
        return {id,detail:'Shared vertices must have identical existing and finished elevations. Check '+old.id+' and '+id+'.'};
      const node={...point(x,y),z,f,id};
      nodes.set(location,node);
      vertices.push(node);
    }
    const sides=vertices.map((a,i)=>[a,vertices[(i+1)%3]]);
    if(!contained(vertices,sides,ring))
      return {id,detail:'Triangle '+id+' extends outside the parcel. Check the grid and split the surface at the boundary.'};
    edges.push(...sides);
  }
  for(const [a,b] of edges)for(const p of nodes.values()){
    const dx=b.x-a.x,dy=b.y-a.y,u=p.x-a.x,v=p.y-a.y;
    if(u*dy===v*dx&&u*(u-dx)+v*(v-dy)<0n)
      return {id:a.id,detail:'Split adjoining triangle edges at each shared vertex. Check '+a.id+' and '+p.id+'.'};
  }
  return null;
}
