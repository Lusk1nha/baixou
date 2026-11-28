-- The optional AI judge's opinion on a probable candidate (D16, D22), kept so the same pair is never judged twice.
ALTER TABLE candidates ADD COLUMN opinion TEXT;         -- same | variant | different, NULL when never judged
ALTER TABLE candidates ADD COLUMN opinion_reason TEXT;  -- one line in pt-BR, written by the model
