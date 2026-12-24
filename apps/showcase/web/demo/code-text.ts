/** Original observation text from the retained fictional 4.28 ObservationInspector fixture. */
export const originalObservation =
	'{"principal_subject":"Blue vase","visible_text":["HELLO","WORLD"],"uncertainties":["uncertain edge"]}';

/** Fictional response text at the Scribe writer-response textarea boundary. */
export const writerPacket =
	'\n\tWriter response\r\n\r\n' +
	'  <img src="/unexpected-code-image" onerror="throw new Error(1)"> & café 🌿\r\n' +
	'\t' +
	'reference/'.repeat(66) +
	'\r\n' +
	'\tReview the supplied reference.  \r\n'.repeat(22) +
	'  End of packet  \n';
