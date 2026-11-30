// Older configurations saved global releases without an explicit frame.
export function junctionFrame(facade,key){
 return facade.junctionFrames?.[key]??(facade.junctions?.[key]?.length?'global':'post');
}
