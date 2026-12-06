-- Sessies: het refresh-token staat in een httpOnly-cookie, hier alleen de hash
-- (sha256). Met de gebruiker verdwijnen ook zijn sessies. utf16 zoals users: de
-- kolommen van een foreign key moeten dezelfde tekenset hebben.
CREATE TABLE `refresh_tokens` (
  `token_hash` char(64) NOT NULL,
  `user_id` char(36) NOT NULL,
  `created_at` datetime NOT NULL,
  `expires_at` datetime NOT NULL,
  PRIMARY KEY (`token_hash`),
  KEY `refresh_tokens_user_id_index` (`user_id`),
  CONSTRAINT `refresh_tokens_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf16;
