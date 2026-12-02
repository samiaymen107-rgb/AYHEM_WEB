# AYHEM Banking Intelligence — Note de capacités techniques

**Statut :** architecture cible et composants en cours de validation. Ce document ne constitue pas une attestation de sécurité ni une preuve de conformité.

## 1. Architecture logique

1. **Canal utilisateur** — interface web responsive, RTL/LTR, arabe et français.
2. **Couche d'import** — saisie manuelle et fichiers fournis volontairement par l'utilisateur; OCR futur avec écran de correction obligatoire.
3. **Normalisation** — dates, montants, devises, libellés, catégories et provenance.
4. **Services d'analyse** — agrégations déterministes, tendances et explications générées à partir des seules données autorisées.
5. **Persistance** — tables Finance séparées, identité issue de la session authentifiée et politiques RLS par propriétaire.
6. **Adaptateur institutionnel futur** — interface en lecture seule, activée uniquement après spécifications, autorisation écrite et validation sécurité.

## 2. Composants présents dans le dépôt

- Prototype HTML autonome sous `prototypes/ayhem-banking-intelligence/`.
- Schéma Finance séparé sous `supabase/migrations/202612020002_ayhem_finance_core.sql`.
- Adaptateur client sous `integrations/supabase/ayhem-finance-data.js`.
- Tests de contrat et test PostgreSQL isolé.
- Import confirmé par RPC transactionnelle afin que l'insertion des opérations et le changement d'état du lot soient atomiques.

## 3. Contrôles prévus / implémentés dans le code

- RLS activée sur les tables Finance.
- `owner_id` dérivé de `auth.uid()`, jamais accepté depuis l'entrée utilisateur.
- Refus d'accès anonyme aux tables et au RPC d'import.
- Validation côté client et contraintes côté base.
- Détection des doublons par clé dédiée lorsque fournie.
- Confirmation explicite avant import.
- Aucune clé service-role ni donnée d'identification bancaire dans le client.

## 4. Limites connues

- Le prototype autonome est une simulation locale, pas un service connecté.
- Le parsing XLSX et l'OCR ne sont pas encore intégrés dans le flux utilisateur final.
- Aucun connecteur STB ni autre connecteur bancaire n'est livré.
- La recherche conversationnelle financière, les journaux d'audit institutionnels, l'administration multi-tenant et les fonctions de conformité restent à développer.
- Les tests CI doivent réussir avant de considérer le lot comme validé.

## 5. Exigences avant pilote réel

- Modèle de menace et cartographie des flux.
- Revue indépendante du code, des dépendances et des politiques d'accès.
- Chiffrement, gestion des clés, sauvegarde/restauration et réponse aux incidents documentés.
- Validation juridique et réglementaire tunisienne, secret bancaire, protection des données et hébergement.
- Autorisation écrite du partenaire bancaire et jeu de données de test approuvé.
- Tests de charge, sécurité, accessibilité et recette métier.

## 6. Principe d'intégration bancaire

Aucun accès direct à un système bancaire n'est supposé. Toute intégration devra utiliser une interface officiellement documentée et autorisée par la banque, avec portée minimale et accès en lecture seule au départ.
