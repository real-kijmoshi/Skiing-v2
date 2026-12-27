import { Observable } from './observable'
import { colorsIn, DAYLIGHT, type Colors } from '../ui/theme'

/** The snow at the bottom of the home screen, so the bar below it stands on the same snow. */
class Mood extends Observable<{ colors: Colors }> { constructor() { super({ colors: colorsIn(DAYLIGHT) }) }
  paint(colors: Colors) { this.set({ colors }) }
}
export const mood = new Mood()
