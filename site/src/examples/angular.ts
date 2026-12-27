// @ts-nocheck: Angular is not one of this site's packages
import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core'
import 'spinning-ascii/tag'
import lighthouse from './lighthouse.json'

@Component({
  selector: 'app-hero',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `<spinning-ascii [figure]="lighthouse" [speed]="0.5"></spinning-ascii>`,
})
export class Hero {
  lighthouse = lighthouse
}
