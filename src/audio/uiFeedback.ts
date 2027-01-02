import type {UiTapKind} from "./foley";
/** Only explicit local UI cancellation IDs are cancellation sounds.
 * A generic button never implies authoritative game acceptance. */
export function buttonFeedback(testId:string|undefined,disabled:boolean,ariaDisabled:string|null):UiTapKind|undefined {
 if(disabled||ariaDisabled==="true")return;
 return testId==="cancel-deselect"||testId==="multi-build-cancel"?"cancel":"click";
}
/** Preserve an immediate tactile click, but allow a different restrained
 * command confirmation/cancel after it without a second generic click. */
export function uiFeedback(kind:UiTapKind,previous:UiTapKind|undefined,elapsed:number):{gain:number;delay:number}|undefined {
 if(kind==="hover"&&elapsed<.12)return;
 if(kind!=="hover"&&elapsed<.045&&previous===kind)return;
 if(kind==="click"&&elapsed<.055&&(previous==="confirm"||previous==="cancel"))return;
 const handoff=(kind==="confirm"||kind==="cancel")&&previous==="click"&&elapsed<.045;
 return {gain:kind==="hover"?.12:kind==="cancel"?.27:kind==="confirm"?(handoff ? .24 : .34):.31,delay:handoff ? .018 : 0};
}
