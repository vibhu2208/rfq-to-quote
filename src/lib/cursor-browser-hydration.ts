/** Cursor's built-in browser stamps this on nodes so agents can address them. */
export const CURSOR_BROWSER_REF_ATTR = "data-cursor-ref";

export function stripCursorBrowserRefs(root: ParentNode): void {
  if (root instanceof Element && root.hasAttribute(CURSOR_BROWSER_REF_ATTR)) {
    root.removeAttribute(CURSOR_BROWSER_REF_ATTR);
  }
  root.querySelectorAll(`[${CURSOR_BROWSER_REF_ATTR}]`).forEach((element) => {
    element.removeAttribute(CURSOR_BROWSER_REF_ATTR);
  });
}

/**
 * Dev-only: Cursor injects `data-cursor-ref` while HTML is parsing, which Next.js
 * reports as a hydration mismatch. Strip those attrs through hydration, then
 * stop so later inspector snapshots can keep using them.
 */
export function cursorBrowserHydrationScript(): string {
  return `(function(){
  var attr=${JSON.stringify(CURSOR_BROWSER_REF_ATTR)};
  var proto=Element.prototype;
  var origSet=proto.setAttribute;
  var origSetNS=proto.setAttributeNS;
  function isRef(name){return String(name).toLowerCase()===attr;}
  function strip(node){
    if(!node||node.nodeType!==1)return;
    if(node.hasAttribute(attr))node.removeAttribute(attr);
    var nested=node.querySelectorAll("["+attr+"]");
    for(var i=0;i<nested.length;i++)nested[i].removeAttribute(attr);
  }
  proto.setAttribute=function(name,value){
    if(isRef(name))return;
    return origSet.call(this,name,value);
  };
  proto.setAttributeNS=function(ns,name,value){
    if(isRef(name))return;
    return origSetNS.call(this,ns,name,value);
  };
  strip(document.documentElement);
  var observer=typeof MutationObserver==="undefined"?null:new MutationObserver(function(mutations){
    for(var i=0;i<mutations.length;i++){
      var mutation=mutations[i];
      if(mutation.type==="attributes"&&mutation.attributeName===attr){
        mutation.target.removeAttribute(attr);
      }else if(mutation.type==="childList"){
        for(var j=0;j<mutation.addedNodes.length;j++)strip(mutation.addedNodes[j]);
      }
    }
  });
  if(observer)observer.observe(document.documentElement,{attributes:true,childList:true,subtree:true});
  function stop(){
    if(observer)observer.disconnect();
    proto.setAttribute=origSet;
    proto.setAttributeNS=origSetNS;
  }
  function scheduleStop(){setTimeout(stop,3000);}
  if(document.readyState==="complete")scheduleStop();
  else window.addEventListener("load",scheduleStop);
})();`;
}
