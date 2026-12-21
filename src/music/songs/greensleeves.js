/**
 * Greensleeves, A minor, 6/8. Public domain; transcribed by hand rather than
 * lifted from a MIDI of unknown provenance.
 *
 * NOTE: this transcription has not been checked by ear. The tests verify it is
 * structurally well-formed and harmonically clean, not that it is the correct
 * tune. Fixing a wrong note means editing this file and nothing else.
 *
 * Length is set by `form`: eight passes at 0.28s per eighth is about 1:49 of
 * active play. Change that one line to make the song shorter or longer.
 */
export const greensleeves = {
  id: 'greensleeves',
  title: 'Greensleeves',
  key: 'Am',
  eighth: 0.28,
  meter: 6,

  // Pitch classes the melody may use: A natural minor plus the G# leading
  // tone. Declaring this lets validateSong catch a mistyped note.
  scale: [0, 2, 4, 5, 7, 8, 9, 11],

  sections: {
    // Verse: "Alas my love, you do me wrong"
    A: {
      pickup: 1,
      chords: ['Am', 'G', 'G', 'E', 'Am', 'G', 'G', 'E'],
      melody: [
        [69, 1],
        [72, 2], [74, 1], [76, 2], [77, 1],
        [76, 3], [74, 2], [71, 1],
        [67, 2], [69, 1], [71, 2], [72, 1],
        [69, 3], [69, 2], [68, 1],
        [72, 2], [74, 1], [76, 2], [77, 1],
        [76, 3], [74, 2], [71, 1],
        [67, 2], [69, 1], [71, 2], [72, 1],
        [69, 3], [68, 2], [69, 1],
      ],
    },

    // Refrain: "Greensleeves was all my joy" — sits higher, the memorable half
    B: {
      chords: ['C', 'G', 'Am', 'E', 'C', 'G', 'Am', 'Am'],
      melody: [
        [79, 3], [77, 1], [76, 2],
        [74, 3], [71, 2], [67, 1],
        [69, 2], [71, 1], [72, 2], [69, 1],
        [69, 3], [68, 2], [64, 1],
        [79, 3], [77, 1], [76, 2],
        [74, 3], [71, 2], [67, 1],
        [69, 2], [71, 1], [72, 2], [71, 1],
        [69, 6],
      ],
    },
  },

  form: ['A', 'A', 'B', 'B', 'A', 'A', 'B', 'B'],
}
