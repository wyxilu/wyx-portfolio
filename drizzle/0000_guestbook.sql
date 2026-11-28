CREATE TABLE guestbook_notes (
  id TEXT PRIMARY KEY,
  message TEXT NOT NULL CHECK(length(message) BETWEEN 1 AND 200),
  author TEXT NOT NULL CHECK(length(author) BETWEEN 1 AND 20),
  color TEXT NOT NULL CHECK(color IN ('yellow','pink','blue','coral','green')),
  createdAt TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','hidden')),
  rotation INTEGER NOT NULL CHECK(rotation BETWEEN -3 AND 3)
);
CREATE INDEX guestbook_notes_feed ON guestbook_notes (status, createdAt DESC, id DESC);

CREATE TABLE guestbook_rate (
  fingerprint TEXT NOT NULL,
  window INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (fingerprint, window)
);
CREATE INDEX guestbook_rate_window ON guestbook_rate (window);
