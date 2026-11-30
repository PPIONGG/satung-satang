export const ALLOWED_COMMENT =
  /^\s*(?:External:|License:|See https?:\/\/|eslint-(?:disable|enable)|@ts-expect-error|prettier-ignore|\/\s*<reference)/;

const noComments = {
  meta: {
    type: 'suggestion',
    messages: {
      comment:
        'No comments in code (CODING_STANDARDS.md "Comment"). Rename, extract or type it instead; behaviour forced by something external starts with "External:".',
    },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          const text = comment.value.replace(/^\*+/, '');
          if (!ALLOWED_COMMENT.test(text)) context.report({ loc: comment.loc, messageId: 'comment' });
        }
      },
    };
  },
};

export default { rules: { 'no-comments': noComments } };
