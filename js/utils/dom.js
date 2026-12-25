// Zkratka pro získání elementu podle id
export const $ = id => document.getElementById(id);

// Rukopisné písmo nemá ě, š, č… Text s nimi se celý napíše písmem rozhraní, aby se znaky nemíchaly.
export function plainLetters(node, text = node.textContent) {
  node.classList.toggle('plain-letters', /[\u0100-\u024f\u0370-\uffff]/.test(text));
  return node;
}
