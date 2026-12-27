import { fromImage, mount } from 'spinning-ascii'

const image = new Image()
image.src = 'logo.png'
await image.decode()

const picture = fromImage(image)   // null when the picture is empty
if (picture) mount(document.getElementById('box')!, picture)
