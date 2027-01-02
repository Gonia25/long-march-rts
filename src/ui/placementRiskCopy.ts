/** Native advisory counts only: the UI neither predicts routes nor blocks
 * intentional remote foundations. Keep the existing override available. */
export function placementRiskCopy(workers:number,producers=0,unreachableFoundations=0):{title:string;text:string} {
  const title=producers>0?"Keep routes and exits open?":unreachableFoundations>0?"Can your builders reach this site?":"Keep the supply route open?";
  const risks:string[]=[];
  if(workers>0)risks.push("cut off "+workers+" working civilian"+(workers===1?"":"s")+" from their resources or drop-off");
  if(producers>0)risks.push("block the last exit for new units at "+producers+" production building"+(producers===1?"":"s"));
  const parts:string[]=[];
  if(risks.length)parts.push("This placement may "+risks.join(" and ")+".");
  if(unreachableFoundations>0)parts.push("No selected civilian can reach "+unreachableFoundations+" proposed foundation"+(unreachableFoundations===1?"":"s")+" from their current positions.");
  if(!parts.length)parts.push("Check this placement before building.");
  parts.push("Choose a different site, or build anyway.");
  return {title,text:parts.join(" ")};
}
