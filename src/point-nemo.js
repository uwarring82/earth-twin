'use strict';
// All place copy and values come from the embedded record.
function pointNemoCard(el,data){
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const p=s=>'<p>'+escape(s)+'</p>';
  function source(id){
    const s=data.sources[id];
    return '<details><summary><a href="'+escape(s.url)+'" target="_blank" rel="noopener">'+escape(s.title)+'</a> · Rights</summary>'+p(s.rights)+(s.rights_url?'<a href="'+escape(s.rights_url)+'">'+escape(s.rights_url)+'</a>':'')+'</details>';
  }
  function section(title,record,body){
    return '<section><h3>'+escape(title)+'</h3>'+p(record.kind+' · '+data.kinds[record.kind])+body+(record.source?source(record.source):'')+'</section>';
  }
  return position=>{
    const c=data.coasts,d=data.depth,t=data.water_temperature,v=data.surface_current,s=data.spacecraft;
    el.innerHTML=p(data.definition)+p(twinReview(data.review_status.position))+section('Position',position,
      p(position.label)+p(Math.abs(position.lat).toFixed(4)+'° S, '+Math.abs(position.lon).toFixed(4)+'° W')+p(position.published_distance_km+' km')+
      p(data.position_history.note)+source(data.position_history.source))+
      section('Coasts',c,c.points.map(coast=>p(coast.name+' · '+coast.region+' · '+c.distance_km[position.id][coast.id]+' km')).join('')+p(c.method)+p(c.note))+
      section('Drawn great-circle guides',{kind:'drawn',source:c.source},'')+
      section('Depth',d,p(d.depth_m[position.id]+' m')+p(d.sampling)+p(d.range_note)+p(d.note))+
      section('Water temperature',t,p('48.5°S: '+t.surface_celsius.cell_48_5S+' °C; 49.5°S: '+t.surface_celsius.cell_49_5S+' °C')+p(t.sampling)+p(t.note))+
      section('Surface current',v,p('Mean speed: '+v.mean_speed_m_s+' m/s')+p('Mean vector: '+v.mean_vector_m_s+' m/s; toward '+v.toward_degrees+'°')+p(v.sampling)+p(v.note))+
      section('Spacecraft',s,s.statements.map(x=>p(x.text)+source(x.source)).join('')+p(s.missing));
  };
}
