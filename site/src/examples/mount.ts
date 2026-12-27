import { mount } from 'spinning-ascii'

const figure = mount(document.getElementById('box')!, 'cat', { speed: 0.5 })

figure.set('donut')           // turns into another figure
figure.update({ speed: 2 })   // changes a setting
figure.destroy()              // takes it off the page
