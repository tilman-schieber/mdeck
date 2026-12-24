// Stands in for the reference reader's way to fetch a file while everything
// waits for it, which a page does not have. References come from files here.
export default () => { throw new Error('References are not fetched from the web here') }
