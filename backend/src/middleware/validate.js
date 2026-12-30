const { ZodError } = require('zod');

function validate(schemas) {
  return function validationMiddleware(req, res, next) {
    try {
      if (schemas.body) req.body = schemas.body.parse(req.body);
      if (schemas.query) req.validatedQuery = schemas.query.parse(req.query);
      if (schemas.params) req.params = schemas.params.parse(req.params);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const details = error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        }));
        return next(Object.assign(new Error('Please check the highlighted fields.'), { status: 422, details }));
      }
      return next(error);
    }
  };
}

module.exports = validate;
