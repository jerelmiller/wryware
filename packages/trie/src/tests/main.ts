import * as assert from "assert";
import { Trie } from "../index.js";

describe("Trie", function () {
  it("can be imported", function () {
    assert.strictEqual(typeof Trie, "function");
  });

  it("can hold objects weakly", function () {
    const trie = new Trie<object>(true);
    assert.strictEqual((trie as any).weakness, true);
    const obj1 = {};
    assert.strictEqual(
      trie.lookup(obj1, 2, 3),
      trie.lookup(obj1, 2, 3),
    );
    const obj2 = {};
    assert.notStrictEqual(
      trie.lookup(1, obj2),
      trie.lookup(1, obj2, 3),
    );
    assert.strictEqual((trie as any).weak.has(obj1), true);
    assert.strictEqual((trie as any).strong.has(obj1), false);
    assert.strictEqual((trie as any).strong.get(1).weak.has(obj2), true);
    assert.strictEqual((trie as any).strong.get(1).weak.get(obj2).strong.has(3), true);
  });

  it("can disable WeakMap", function () {
    const trie = new Trie<object>(false);
    assert.strictEqual((trie as any).weakness, false);
    const obj1 = {};
    assert.strictEqual(
      trie.lookup(obj1, 2, 3),
      trie.lookup(obj1, 2, 3),
    );
    const obj2 = {};
    assert.notStrictEqual(
      trie.lookup(1, obj2),
      trie.lookup(1, obj2, 3),
    );
    assert.strictEqual(typeof (trie as any).weak, "undefined");
    assert.strictEqual((trie as any).strong.has(obj1), true);
    assert.strictEqual((trie as any).strong.has(1), true);
    assert.strictEqual((trie as any).strong.get(1).strong.has(obj2), true);
    assert.strictEqual((trie as any).strong.get(1).strong.get(obj2).strong.has(3), true);
  });

  it("can produce data types other than Object", function () {
    const symbolTrie = new Trie(true, args => Symbol.for(args.join(".")));
    const s123 = symbolTrie.lookup(1, 2, 3);
    assert.strictEqual(s123.toString(), "Symbol(1.2.3)");
    assert.strictEqual(s123, symbolTrie.lookup(1, 2, 3));
    assert.strictEqual(s123, symbolTrie.lookupArray([1, 2, 3]));
    const sNull = symbolTrie.lookup();
    assert.strictEqual(sNull.toString(), "Symbol()");

    const regExpTrie = new Trie(true, args => new RegExp("^(" + args.join("|") + ")$"));
    const rXYZ = regExpTrie.lookup("x", "y", "z");
    assert.strictEqual(rXYZ.test("w"), false);
    assert.strictEqual(rXYZ.test("x"), true);
    assert.strictEqual(rXYZ.test("y"), true);
    assert.strictEqual(rXYZ.test("z"), true);
    assert.strictEqual(String(rXYZ), "/^(x|y|z)$/");

    class Data {
      constructor(public readonly args: any[]) {}
    }
    const dataTrie = new Trie(true, args => new Data(args));
    function checkData(...args: any[]) {
      const data = dataTrie.lookupArray(args);
      assert.strictEqual(data instanceof Data, true);
      assert.notStrictEqual(data.args, args);
      assert.deepStrictEqual(data.args, args);
      assert.strictEqual(data, dataTrie.lookup(...args));
      assert.strictEqual(data, dataTrie.lookupArray(arguments));
      return data;
    }
    const datas = [
      checkData(),
      checkData(1),
      checkData(1, 2),
      checkData(2),
      checkData(2, 3),
      checkData(true, "a"),
      checkData(/asdf/i, "b", function oyez() {}),
    ];
    // Verify that all Data objects are distinct.
    assert.strictEqual(new Set(datas).size, datas.length);
  });

  it("can peek at values", function () {
    const trie = new Trie(true, (args) => args);

    const obj = {};
    assert.strictEqual(trie.peek(1, 2, 'x'), undefined);
    assert.strictEqual(trie.peek(1, 2, obj), undefined);
    assert.strictEqual(trie.peekArray([1, 2, 'x']), undefined);
    assert.strictEqual(trie.peekArray([1, 2, obj]), undefined);
    // peek/peekArray should not create anything on its own
    assert.strictEqual(trie['weak'], undefined);
    assert.strictEqual(trie['strong'], undefined);
    assert.strictEqual(trie['data'], undefined);

    const data1 = trie.lookup(1, 2, 'x');
    const data2 = trie.lookup(1, 2, obj);

    assert.strictEqual(trie.peek(1, 2, 'x'), data1);
    assert.strictEqual(trie.peek(1, 2, obj), data2);
    assert.strictEqual(trie.peekArray([1, 2, 'x']), data1);
    assert.strictEqual(trie.peekArray([1, 2, obj]), data2);
  });

  describe("can remove values", function () {
    it("will remove values", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2, "x");
      trie.remove(1, 2, "x");
      assert.strictEqual(trie.peek(1, 2, "x"), undefined);
    });

    it("removing will return the value", () => {
      const trie = new Trie(true, (args) => args);

      const data = trie.lookup(1, 2, "x");
      assert.strictEqual(trie.remove(1, 2, "x"), data);
    });

    it("will remove empty parent nodes", () => {
      const trie = new Trie(true, (args) => args);

      const data = trie.lookup(1, 2, "x");
      assert.strictEqual(trie.peek(1, 2, "x"), data);
      assert.equal(pathExistsInTrie(trie, 1, 2, "x"), true);
      assert.strictEqual(trie.remove(1, 2, "x"), data);
      assert.equal(pathExistsInTrie(trie, 1), false);
    });

    it("will not remove parent nodes with other children", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2, "x");
      const data = trie.lookup(1, 2);
      trie.remove(1, 2, "x");
      assert.strictEqual(trie.peek(1, 2, "x"), undefined);
      assert.strictEqual(trie.peek(1, 2), data);
    });

    it("will remove data, not the full node, if a node still has children", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2);
      const data = trie.lookup(1, 2, "x");
      trie.remove(1, 2);
      assert.strictEqual(trie.peek(1, 2), undefined);
      assert.strictEqual(trie.peek(1, 2, "x"), data);
    });

    it("will remove direct children", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1);
      trie.remove(1);
      assert.strictEqual(trie.peek(1), undefined);
    });

    it("will remove nodes from WeakMaps", () => {
      const trie = new Trie(true, (args) => args);
      const obj = {};
      const data = trie.lookup(1, obj, "x");
      assert.equal(pathExistsInTrie(trie, 1), true);
      assert.strictEqual(trie.remove(1, obj, "x"), data);
      assert.strictEqual(trie.peek(1, obj, "x"), undefined);
      assert.equal(pathExistsInTrie(trie, 1, obj), false);
    });

    it("will not remove nodes if they contain an (even empty) WeakMap", () => {
      const trie = new Trie(true, (args) => args);
      const obj = {};

      const data = trie.lookup(1, 2, "x");
      trie.lookup(1, obj);
      trie.remove(1, obj);

      assert.strictEqual(trie.peek(1, 2, "x"), data);
      assert.equal(pathExistsInTrie(trie, 1), true);
      assert.equal(pathExistsInTrie(trie, 1, 2), true);
      assert.strictEqual(trie.remove(1, 2, "x"), data);
      assert.equal(pathExistsInTrie(trie, 1), true);
      assert.equal(pathExistsInTrie(trie, 1, 2), false);
    });

    it("will not remove parents that hold falsy data", () => {
      const trie = new Trie<number>(true, () => 0);

      trie.lookup(1);
      trie.lookup(1, 2);

      assert.equal(trie.remove(1, 2), 0);
      assert.strictEqual(trie.peek(1), 0);
    });

    it("will remove subtrees at specific paths", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2);
      trie.lookup(1, 3);

      const expected = getTrieAtPath(trie, 1);
      assert.strictEqual(trie.prune(1), expected);
      assert.strictEqual(trie.peek(1, 2), undefined);
      assert.strictEqual(trie.peek(1, 3), undefined);
      assert.equal(pathExistsInTrie(trie, 1), false);
    });

    it("will remove subtrees at intermediate paths", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2, "x");
      trie.lookup(1, 2, "y");

      const expected = getTrieAtPath(trie, 1, 2);
      assert.strictEqual(trie.prune(1, 2), expected);
      assert.strictEqual(trie.peek(1, 2, "x"), undefined);
      assert.strictEqual(trie.peek(1, 2, "y"), undefined);
      assert.equal(pathExistsInTrie(trie, 1, 2), false);
    });

    it("will remove subtrees with weak maps", () => {
      const trie = new Trie(true, (args) => args);
      const key = {};

      trie.lookup(1, key, "x");
      trie.lookup(1, key, "y");

      const expected = getTrieAtPath(trie, 1, key);
      assert.strictEqual(trie.prune(1, key), expected);
      assert.strictEqual(trie.peek(1, key, "x"), undefined);
      assert.strictEqual(trie.peek(1, key, "y"), undefined);
      assert.equal(pathExistsInTrie(trie, 1, key), false);
    });

    it("will return the pruned subtree", () => {
      const trie = new Trie(true, (args) => args);

      const data1 = trie.lookup(1);
      const data12 = trie.lookup(1, 2);
      const data13x = trie.lookup(1, 3, "x");

      const expected = getTrieAtPath(trie, 1);
      const pruned = trie.prune(1)!;
      assert.strictEqual(pruned, expected);
      assert.strictEqual(pruned.peek(), data1);
      assert.strictEqual(pruned.peek(2), data12);
      assert.strictEqual(pruned.peek(3, "x"), data13x);
    });

    it("will return the pruned subtree with weak keys", () => {
      const trie = new Trie(true, (args) => args);
      const key = {};

      const dataX = trie.lookup(1, key, "x");
      const dataY = trie.lookup(1, key, "y");

      const expected = getTrieAtPath(trie, 1, key);
      const pruned = trie.prune(1, key)!;
      assert.strictEqual(pruned, expected);
      assert.strictEqual(pruned.peek("x"), dataX);
      assert.strictEqual(pruned.peek("y"), dataY);
    });

    it("will detach the pruned subtree from the trie", () => {
      const trie = new Trie(true, (args) => args);

      const data = trie.lookup(1, 2);
      const expected = getTrieAtPath(trie, 1);
      const pruned = trie.prune(1)!;
      assert.strictEqual(pruned, expected);

      // Looking up the same path in the trie creates a new node...
      const newData = trie.lookup(1, 2);
      assert.notStrictEqual(newData, data);
      // ...without affecting the pruned subtree...
      assert.strictEqual(pruned.peek(2), data);

      // ...and changes to the pruned subtree don't show up in the trie.
      pruned.lookup(3);
      assert.strictEqual(trie.peek(1, 3), undefined);
      pruned.remove(2);
      assert.strictEqual(trie.peek(1, 2), newData);
    });

    it("will not remove other parents that share a child", () => {
      const trie = new Trie(true, (args) => args);
      const key = {};

      trie.lookup(1, key, "x");
      const data = trie.lookup(2, key, "y");

      const expected = getTrieAtPath(trie, 1, key);
      assert.strictEqual(trie.prune(1, key), expected);
      assert.strictEqual(trie.peek(1, key, "x"), undefined);
      assert.equal(pathExistsInTrie(trie, 1, key), false);
      assert.strictEqual(trie.peek(2, key, "y"), data);
    });

    it("will not remove other siblings", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2);
      const data = trie.lookup(1, 3);

      const expected = getTrieAtPath(trie, 1, 2);
      assert.strictEqual(trie.prune(1, 2), expected);
      assert.strictEqual(trie.peek(1, 2), undefined);
      assert.equal(pathExistsInTrie(trie, 1, 2), false);
      assert.strictEqual(trie.peek(1, 3), data);
    });

    it("will not remove parents with data in the path", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2);
      const data = trie.lookup(1);

      const expected = getTrieAtPath(trie, 1, 2);
      assert.strictEqual(trie.prune(1, 2), expected);
      assert.strictEqual(trie.peek(1, 2), undefined);
      assert.equal(pathExistsInTrie(trie, 1, 2), false);
      assert.strictEqual(trie.peek(1), data);
    });

    it("will return undefined when the path does not exist", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2);

      assert.strictEqual(trie.prune(1, 2, 3), undefined);
      assert.strictEqual(trie.prune(1, 3), undefined);
      assert.strictEqual(trie.prune(2, 3), undefined);
    });

    it("will not modify existing paths when the path does not exist", () => {
      const trie = new Trie(true, (args) => args);

      const data = trie.lookup(1, 2);

      assert.strictEqual(trie.prune(1, 2, 3), undefined);
      assert.strictEqual(trie.prune(1, 3), undefined);
      assert.strictEqual(trie.peek(1, 2), data);
      assert.equal(pathExistsInTrie(trie, 1, 2), true);
    });

    it("will remove data on the node at the given path", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1);
      trie.lookup(1, 2);

      const expected = getTrieAtPath(trie, 1);
      assert.strictEqual(trie.prune(1), expected);
      assert.strictEqual(trie.peek(1), undefined);
      assert.strictEqual(trie.peek(1, 2), undefined);
      assert.equal(pathExistsInTrie(trie, 1), false);
    });

    it("will remove leaf nodes", () => {
      const trie = new Trie(true, (args) => args);

      const data = trie.lookup(1, 2, "x");
      const expected = getTrieAtPath(trie, 1, 2, "x");
      const pruned = trie.prune(1, 2, "x")!;
      assert.strictEqual(pruned, expected);
      assert.strictEqual(pruned.peek(), data);
      assert.strictEqual(trie.peek(1, 2, "x"), undefined);
      assert.equal(pathExistsInTrie(trie, 1), false);
    });

    it("will remove empty parent nodes", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2, "x");
      trie.lookup(1, 2, "y");

      const expected = getTrieAtPath(trie, 1, 2);
      assert.strictEqual(trie.prune(1, 2), expected);
      assert.equal(pathExistsInTrie(trie, 1, 2), false);
      assert.equal(pathExistsInTrie(trie, 1), false);
    });

    it("will not remove parent nodes that contain an (even empty) WeakMap", () => {
      const trie = new Trie(true, (args) => args);
      const obj = {};

      trie.lookup(1, obj, "x");

      const expected = getTrieAtPath(trie, 1, obj);
      assert.strictEqual(trie.prune(1, obj), expected);
      assert.strictEqual(trie.peek(1, obj, "x"), undefined);
      assert.equal(pathExistsInTrie(trie, 1, obj), false);
      // A WeakMap's size can't be checked, so the parent is kept, matching
      // the behavior of `remove`.
      assert.equal(pathExistsInTrie(trie, 1), true);
    });

    it("will return undefined when pruning the same path twice", () => {
      const trie = new Trie(true, (args) => args);

      trie.lookup(1, 2);

      const expected = getTrieAtPath(trie, 1);
      assert.strictEqual(trie.prune(1), expected);
      assert.strictEqual(trie.prune(1), undefined);
    });

    it("will not create anything when the path does not exist", () => {
      const trie = new Trie(true, (args) => args);

      assert.strictEqual(trie.prune(1, 2), undefined);
      assert.strictEqual(trie.prune({}, 2), undefined);
      assert.strictEqual(trie["weak"], undefined);
      assert.strictEqual(trie["strong"], undefined);
      assert.strictEqual(trie["data"], undefined);
    });

    it("will create fresh data on lookup after pruning", () => {
      let calls = 0;
      const trie = new Trie(true, (args) => {
        calls++;
        return args;
      });

      const data = trie.lookup(1, 2);
      assert.equal(calls, 1);

      const expected = getTrieAtPath(trie, 1);
      assert.strictEqual(trie.prune(1), expected);

      const newData = trie.lookup(1, 2);
      assert.equal(calls, 2);
      assert.notStrictEqual(newData, data);
      assert.deepStrictEqual(newData, [1, 2]);
    });

    it("will not remove anything when called with no arguments", () => {
      const trie = new Trie(true, (args) => args);
      const obj = {};

      const data = trie.lookup();
      const data12 = trie.lookup(1, 2);
      const dataObj = trie.lookup(obj, "x");

      assert.strictEqual(trie.prune(), undefined);
      assert.strictEqual(trie.pruneArray([]), undefined);
      assert.strictEqual(trie.peek(), data);
      assert.strictEqual(trie.peek(1, 2), data12);
      assert.strictEqual(trie.peek(obj, "x"), dataObj);
    });

    it("will return undefined when called with no arguments on an empty trie", () => {
      const trie = new Trie(true, (args) => args);

      assert.strictEqual(trie.prune(), undefined);
      assert.strictEqual(trie.pruneArray([]), undefined);
    });

    it("pruneArray works with arrays", () => {
      const trie = new Trie(true, (args) => args);

      const dataX = trie.lookup(1, 2, "x");
      const data = trie.lookup(1, 3);

      const expected = getTrieAtPath(trie, ...[1, 2]);
      const pruned = trie.pruneArray([1, 2])!;
      assert.strictEqual(pruned, expected);
      assert.strictEqual(pruned.peek("x"), dataX);
      assert.strictEqual(trie.peek(1, 2, "x"), undefined);
      assert.strictEqual(trie.peek(1, 3), data);
      assert.strictEqual(trie.pruneArray([1, 2]), undefined);
    });

    it("will remove subtrees keyed by objects when WeakMap is disabled", () => {
      const trie = new Trie(false, (args) => args);
      const obj = {};

      const dataX = trie.lookup(1, obj, "x");
      const data = trie.lookup(1, 2);

      const expected = getTrieAtPath(trie, 1, obj);
      const pruned = trie.prune(1, obj)!;
      assert.strictEqual(pruned, expected);
      assert.strictEqual(pruned.peek("x"), dataX);
      assert.strictEqual(trie.peek(1, obj, "x"), undefined);
      assert.strictEqual((trie as any).strong.get(1).strong.has(obj), false);
      assert.strictEqual(trie.peek(1, 2), data);
    });

    it("will remove subtrees keyed by null, undefined, and functions", () => {
      const trie = new Trie(true, (args) => args);
      const fn = () => {};

      const dataNull = trie.lookup(null, "x");
      const dataUndefined = trie.lookup(undefined, "x");
      const dataFn = trie.lookup(fn, "x");

      const expectedNull = getTrieAtPath(trie, null);
      const prunedNull = trie.prune(null)!;
      assert.strictEqual(prunedNull, expectedNull);
      assert.strictEqual(prunedNull.peek("x"), dataNull);
      assert.strictEqual(trie.peek(null, "x"), undefined);
      assert.strictEqual(trie.peek(undefined, "x"), dataUndefined);

      const expectedUndefined = getTrieAtPath(trie, undefined);
      const prunedUndefined = trie.prune(undefined)!;
      assert.strictEqual(prunedUndefined, expectedUndefined);
      assert.strictEqual(prunedUndefined.peek("x"), dataUndefined);
      assert.strictEqual(trie.peek(undefined, "x"), undefined);

      const expectedFn = getTrieAtPath(trie, fn);
      const prunedFn = trie.prune(fn)!;
      assert.strictEqual(prunedFn, expectedFn);
      assert.strictEqual(prunedFn.peek("x"), dataFn);
      assert.strictEqual(trie.peek(fn, "x"), undefined);
    });
  });

  function getTrieAtPath<Data>(
    trie: Trie<Data>,
    ...path: any[]
  ): Trie<Data> | undefined {
    return path.reduce((node: Trie<Data> | undefined, key: any) => {
      if (!node) return undefined;
      const isObjRef =
        (typeof key === "object" && key !== null) || typeof key === "function";
      const map: Trie<Data>["weak" | "strong"] =
        node["weakness"] && isObjRef ? node["weak"] : node["strong"];
      return map?.get(key);
    }, trie);
  }

  function pathExistsInTrie(trie: Trie<unknown>, ...path: any[]) {
    return getTrieAtPath(trie, ...path) !== undefined;
  }
});
