import { Component, input } from "@angular/core";

/** Form field with a contextual help tooltip (required by the enunciado for every input). */
@Component({
  selector: "app-field",
  template: `<label class="field"><span class="lbl">{{ label() }}@if (help()) {<i class="help" tabindex="0" role="note" [attr.aria-label]="help()" [attr.data-tip]="help()">?</i>}</span><ng-content /></label>`,
})
export class Field {
  readonly label = input.required<string>();
  readonly help = input("");
}
