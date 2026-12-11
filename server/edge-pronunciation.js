import { pinyin } from 'pinyin-pro'

const pinyinOptions = { type: 'all', toneType: 'none' }
const initials = new Map([
  ['b', [['p', 0.35]]], ['p', [['p', 0.26], ['h', 0.23]]], ['m', [['m', 0.43]]], ['f', [['f', 0.43]]],
  ['d', [['t', 0.25]]], ['t', [['t', 0.22], ['h', 0.22]]], ['n', [['n', 0.32]]], ['l', [['l', 0.27]]],
  ['g', [['k', 0.22]]], ['k', [['k', 0.22], ['h', 0.22]]], ['h', [['x', 0.4]]],
  ['j', [['tɕ', 0.35]]], ['q', [['tɕ', 0.26], ['h', 0.22]]], ['x', [['ɕ', 0.38]]],
  ['zh', [['ʂ', 0.38]]], ['ch', [['ʂ', 0.32], ['h', 0.22]]], ['sh', [['ʂ', 0.45]]], ['r', [['ɻ', 0.34]]],
  ['z', [['s', 0.35]]], ['c', [['s', 0.28], ['h', 0.22]]], ['s', [['s', 0.43]]],
])

function syllablePhones({ initial, final, finalHead, finalBody, finalTail, num }) {
  let head = finalHead
  let vowel = finalBody
  let tail = finalTail
  // Pinyin omits the glide after y/w and shortens iou, uei and uen.
  if (initial === 'y') {
    if (head === 'u') head = 'ü'
    else if (vowel === 'u') vowel = 'ü'
    else if (!final.startsWith('i')) head = 'i'
  }
  if (initial === 'w' && !final.startsWith('u')) head = 'u'
  if (final === 'iu') [head, vowel, tail] = ['i', 'o', 'u']
  if (final === 'ui') [head, vowel, tail] = ['u', 'e', 'i']
  if (final === 'un' && initial !== 'y') [head, vowel] = ['u', 'ə']

  if (vowel === 'e') vowel = head === 'i' || head === 'ü' ? 'ɛ' : (tail === 'i' ? 'e' : 'ɤ')
  if (vowel === 'i' && /^(zh|ch|sh|r|z|c|s)$/.test(initial)) vowel = 'ɨ'
  if (final === 'er') [vowel, tail] = ['ɚ', '']
  if (tail === 'o' && vowel === 'a') tail = 'u'
  if (tail === 'ng') tail = 'ŋ'

  const phones = [...(initials.get(initial) ?? [])]
  if (head) phones.push([head, 0.35])
  if (vowel) phones.push([vowel, 1])
  if (tail) phones.push([tail, tail === 'n' || tail === 'ŋ' ? 0.3 : 0.46])
  const total = phones.reduce((sum, [, length]) => sum + length, 0)
  // A neutral-tone syllable usually takes less of a multi-syllable word.
  return phones.map(([phone, length]) => [phone === 'ü' ? 'y' : phone, length / total * (num === 0 ? 0.72 : 1)])
}

export function readEdgeBoundaries(chunk) {
  try {
    const { Metadata } = JSON.parse(chunk.toString())
    if (!Array.isArray(Metadata)) return []
    return Metadata.flatMap(item => {
      const data = item?.Data
      const text = data?.text?.Text
      if (item?.Type !== 'WordBoundary' || typeof text !== 'string' || !text.trim() ||
          !Number.isFinite(data.Offset) || data.Offset < 0 || !Number.isFinite(data.Duration) || data.Duration <= 0) return []
      return [{ start: data.Offset / 1e7, end: (data.Offset + data.Duration) / 1e7, text }]
    })
  } catch {
    return []
  }
}

export function pronounceEdgeWords(text, boundaries) {
  let offset = 0
  const byOffset = new Map(pinyin(text, pinyinOptions).map(syllable => {
    const entry = [offset, syllable]
    offset += syllable.origin.length
    return entry
  }))

  let cursor = 0
  let hasChinese = false
  const words = boundaries.map(({ start, end, text: word }) => {
    const match = text.indexOf(word, cursor)
    const syllables = match < 0 ? pinyin(word, pinyinOptions) : []
    if (match >= 0) {
      for (let index = match; index < match + word.length;) {
        const syllable = byOffset.get(index)
        if (syllable) syllables.push(syllable)
        index += syllable?.origin.length ?? 1
      }
      cursor = match + word.length
    }
    if (syllables.some(syllable => syllable.isZh)) hasChinese = true
    // Luma is spoken as two syllables by Yunxia, including the visible /m/ closure.
    const phones = /^luma$/i.test(word) ? [['l', 0.2], ['u', 0.8], ['m', 0.25], ['ə', 0.6]]
      : syllables.flatMap(syllable => {
        if (syllable.isZh) return syllablePhones(syllable)
        return /[\p{Letter}\p{Number}]/u.test(syllable.origin) ? [['ə', 0.45]] : []
      })
    return { start, end, phones }
  })
  return hasChinese ? words : []
}
