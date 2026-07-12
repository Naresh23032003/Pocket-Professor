-- Curated starter catalog (spec §10: editorial, not LLM-generated).
-- Links + metadata only; ingestion happens per-user on tap (spec §2 rule).

insert into catalog_items (track_template, title, author, url, kind, blurb, order_rank) values
-- Machine learning
('Machine learning', 'Neural Networks: Zero to Hero', 'Andrej Karpathy', 'https://www.youtube.com/playlist?list=PLAqhIrjkxbuWI23v9cThsA9GvCAUhRvKZ', 'playlist', 'Builds backprop and GPT from scratch in code — the best mental model of how nets actually learn.', 1),
('Machine learning', 'StatQuest: Machine Learning', 'Josh Starmer', 'https://www.youtube.com/playlist?list=PLblh5JKOoLUICTaGLRoHQDuF_7q2GfuJF', 'playlist', 'Every core ML idea explained slowly and correctly. Ideal first pass before anything mathy.', 2),
('Machine learning', 'Gradient descent, how neural networks learn', '3Blue1Brown', 'https://www.youtube.com/watch?v=IHZwWFHWa-w', 'youtube', 'The visual intuition for training that textbooks never give you.', 3),
('Machine learning', 'Attention Is All You Need', 'Vaswani et al.', 'https://arxiv.org/pdf/1706.03762', 'pdf_link', 'The transformer paper. Short, readable, and the foundation of everything current.', 4),

-- Data science
('Data science', 'StatQuest: Statistics Fundamentals', 'Josh Starmer', 'https://www.youtube.com/playlist?list=PLblh5JKOoLUK0FLuzwntyYI10UQFUhsY9', 'playlist', 'p-values, distributions, and inference without hand-waving.', 1),
('Data science', 'Python for Data Analysis (open access)', 'Wes McKinney', 'https://wesmckinney.com/book/', 'pdf_link', 'Pandas from its author. The reference for practical data wrangling.', 2),
('Data science', 'Linear Algebra (Essence of)', '3Blue1Brown', 'https://www.youtube.com/playlist?list=PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab', 'playlist', 'The geometric intuition behind every matrix you will ever multiply.', 3),

-- Data engineering
('Data engineering', 'Designing Data-Intensive Applications (talks)', 'Martin Kleppmann', 'https://www.youtube.com/playlist?list=PL4Q4HssKcxYsTTqDdRs6tR4a1EJ2P3bJg', 'playlist', 'The ideas behind the book every data engineer gets told to read.', 1),
('Data engineering', 'Database Systems (CMU 15-445)', 'Andy Pavlo', 'https://www.youtube.com/playlist?list=PLSE8ODhjZXjbj8BMuIrRcacnQh20hmY9g', 'playlist', 'How databases actually work, from a professor who clearly loves them.', 2),

-- Quantum computing
('Quantum computing', 'Quantum Computation (MIT OCW 8.370)', 'Peter Shor & Isaac Chuang', 'https://ocw.mit.edu/courses/8-370x-quantum-information-science-i-spring-2018/', 'pdf_link', 'Quantum information from the people who invented chunks of it.', 1),
('Quantum computing', 'Quantum computing for the very curious', 'Michael Nielsen & Andy Matuschak', 'https://quantum.country/qcvc', 'pdf_link', 'A mnemonic essay — literally built around spaced repetition. Perfect fit.', 2),
('Quantum computing', 'But what is quantum computing?', '3Blue1Brown', 'https://www.youtube.com/watch?v=RQWpF2Gb-gU', 'youtube', 'Grover''s algorithm explained visually, without the hype.', 3);
