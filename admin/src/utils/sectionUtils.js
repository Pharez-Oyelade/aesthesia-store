/**
 * Resolves a product's sectionId / section name against availableSections,
 * returning { sectionDoc, parentDoc, label, isSubcollection }.
 */
export const resolveSectionDisplay = (product, sections = []) => {
  if (!product || product.isSingleDrop || !product.section) {
    return {
      sectionDoc: null,
      parentDoc: null,
      label: "Single Drop",
      isSubcollection: false,
    };
  }

  const byId = new Map(sections.map((s) => [String(s._id), s]));
  const lower = String(product.section || "").trim().toLowerCase();

  let sectionDoc = product.sectionId
    ? byId.get(String(product.sectionId)) || null
    : null;

  if (!sectionDoc && lower) {
    sectionDoc =
      sections.find(
        (s) => !s.parentSection && s.name?.trim().toLowerCase() === lower,
      ) ||
      sections.find((s) => s.name?.trim().toLowerCase() === lower) ||
      null;
  }

  if (!sectionDoc) {
    return {
      sectionDoc: null,
      parentDoc: null,
      label: product.section,
      isSubcollection: false,
    };
  }

  const parentDoc = sectionDoc.parentSection
    ? byId.get(String(sectionDoc.parentSection)) || null
    : null;

  return {
    sectionDoc,
    parentDoc,
    label: parentDoc
      ? `${parentDoc.name} > ${sectionDoc.name}`
      : sectionDoc.name,
    isSubcollection: Boolean(parentDoc),
  };
};
