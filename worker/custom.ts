import type { Genre, Level, Place, Kind, Options } from '../src/shared'

// Add entries inside the array. Examples are commented out so they don't enter real games.
type CustomQuestion = { genre: Genre; level: Level } & (
  | { game: 'truthOrDare'; place: Place; kind: Kind; text: string }
  | { game: 'likely' | 'never'; text: string }
  | { game: 'rather'; options: Options }
)
export const custom: CustomQuestion[] = [
  // {game:'truthOrDare',place:'call',kind:'truth',genre:'Fun',level:'Easy',text:'Who has the best ringtone?'},
  // {game:'truthOrDare',place:'together',kind:'dare',genre:'Spicy',level:'Medium',text:'Write a two-line love poem for a snack.'},
  // {game:'never',genre:'Fun',level:'Easy',text:'Never have I ever missed our usual bus.'},
  // {game:'likely',genre:'Deep',level:'Hard',text:'Who would move away to pursue their dream?'},
  // {game:'rather',genre:'Fun',level:'Medium',options:['Take the bus','Walk together']},
]
