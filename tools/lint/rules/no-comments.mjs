export function createNoComments(allowlist) {
  return {
    name: "no-comments",
    check({ file, program, comments, lineOf }) {
      const real = comments.filter((comment) => !(program.hashbang && comment.start === program.hashbang.start));
      const allowed = allowlist[file] ?? 0;
      if (real.length > allowed) {
        return real.map((comment) => ({
          line: lineOf(comment.start),
          message: `comments are banned: name things so the code explains itself and put background in docs (allowed ${allowed}, found ${real.length})`,
        }));
      }
      if (real.length < allowed) {
        return [{ line: 1, message: `comment-allowlist.json permits ${allowed} comment(s) here but only ${real.length} remain; lower the entry` }];
      }
      return [];
    },
  };
}
