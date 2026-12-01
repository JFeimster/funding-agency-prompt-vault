import records from '../../data/asset-registry.json';
export function CatalogArt({kind,id,className='catalog-art'}:{kind:string;id:string;className?:string}){const a=records.find(x=>x.kind===kind&&x.id===id);return a?<img className={className} src={a.path} alt={a.alt} width={a.width} height={a.height} loading="lazy"/>:null;}
