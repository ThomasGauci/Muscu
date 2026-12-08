// Synchronisation cloud : NON IMPLÉMENTÉE dans cette version.
//
// L'architecture la prépare :
//  - chaque enregistrement (exercice, modèle, séance) a un identifiant unique (UUID)
//    et une date de modification `updatedAt` ;
//  - chaque écriture est journalisée dans le store IndexedDB "outbox"
//    ({ store, id, op: 'put' | 'delete' | 'replaceAll', at }).
//
// Un futur adaptateur n'aura qu'à implémenter cette interface :
//   push(changes)  -> envoie les entrées de l'outbox au serveur
//   pull(since)    -> récupère les enregistrements modifiés depuis `since`
//   resolve(a, b)  -> règle les conflits (par défaut : updatedAt le plus récent l'emporte)
// puis s'enregistrer ici. Tant que `enabled` vaut false, l'interface ne doit jamais
// laisser croire que les données sont synchronisées.

export const sync = {
  enabled: false,
  provider: null,
  statusLabel: 'Non disponible dans cette version',
};
