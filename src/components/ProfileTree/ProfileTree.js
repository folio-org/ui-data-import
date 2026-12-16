import React, {
  memo,
  useEffect,
  useState,
} from 'react';
import {
  useDispatch,
  useSelector,
} from 'react-redux';
import { FormattedMessage } from 'react-intl';
import PropTypes from 'prop-types';

import {
  noop,
  last,
  snakeCase,
  get,
  set,
  isEqual,
} from 'lodash';
import classNames from 'classnames';

import {
  setCurrentProfileTreeContent,
  setProfileTreeContent,
} from '../../redux';

import {
  ENTITY_KEYS,
  PROFILE_TYPES,
  PROFILE_RELATION_TYPES,
  STATE_MANAGEMENT,
  okapiShape,
  DEFAULT_DELETE_MARC_AUTH_ACTION_ID,
  RELATION_SOURCE,
} from '../../utils';
import { ProfileBranch } from './ProfileBranch';
import { ProfileLinker } from './ProfileLinker';

import css from './ProfileTree.css';

export const ProfileTree = memo(({
  parentId = null,
  profileWrapperId = null,
  linkingRules,
  contentData,
  relationsToAdd,
  relationsToDelete,
  okapi,
  onLink = noop,
  onUnlink = noop,
  setData = noop,
  record = null,
  className = null,
  dataAttributes = null,
  showLabelsAsHotLink = false,
  resources,
}) => {
  const dataKey = 'currentData';
  const profileTreeKey = 'profileTreeData';

  const parentRecordData = {
    id: parentId,
    profileId: parentId,
    contentType: PROFILE_TYPES.JOB_PROFILE,
    profileWrapperId,
  };

  const dispatch = useDispatch();
  const isEqualValues = (oldValue, newValue) => isEqual(newValue, oldValue);
  const profileTreeContent = useSelector(state => {
    return get(
      state,
      [STATE_MANAGEMENT.REDUCER, profileTreeKey],
      [],
    );
  }, isEqualValues);
  
  const hasLinkedDeleteMarcAuthActionProfile =
    profileTreeContent.some(profile => profile.content.id === DEFAULT_DELETE_MARC_AUTH_ACTION_ID);
  const isLinkerHidden = record || (!record && contentData.length && hasLinkedDeleteMarcAuthActionProfile);

  const [addedRelations, setAddedRelations] = useState([]);
  const [deletedRelations, setDeletedRelations] = useState([]);

  useEffect(() => {
    setAddedRelations(relationsToAdd || []);
  }, [relationsToAdd]);

  useEffect(() => {
    setDeletedRelations(relationsToDelete || []);
  }, [relationsToDelete]);

  const isSnakeCase = str => str && str.includes('_');

  const massageAddedProfiles = (lines, currentType, order, reactTo = null) => lines.map((item, index) => ({
    id: item.content.id,
    contentType: snakeCase(currentType).slice(0, -1).toLocaleUpperCase(),
    reactTo,
    content: item.content,
    order: order + index,
    childSnapshotWrappers: item.childSnapshotWrappers || [],
  }));

  const findRelIndex = (relations, masterId, line, reactTo) => {
    return relations.findIndex(rel => (rel.masterProfileId === masterId
      && rel.detailProfileId === line.content.id
      && (rel.reactTo !== undefined ? rel.reactTo === reactTo : reactTo === null)));
  };

  const getSubtreeRelations = (line, masterProfileId, reactTo, relations = []) => {
    relations.push({
      masterProfileId,
      detailProfileId: line.profileId || line.content.id,
      reactTo,
      node: line,
    });

    (line.childSnapshotWrappers || []).forEach(child => {
      if (child.contentType !== PROFILE_TYPES.MAPPING_PROFILE) {
        getSubtreeRelations(child, line.profileId || line.content.id, child.reactTo, relations);
      }
    });

    return relations;
  };

  const getRelationKey = ({ masterProfileId, detailProfileId, reactTo }) => (
    JSON.stringify([masterProfileId, detailProfileId, reactTo || null])
  );

  // the same profile can be used in several places, which produces identical relations,
  // so a relation is matched by the tree node it was created for and only then by its key
  const removeRelations = (relations, relationsToRemove) => {
    const remaining = [...relations];

    relationsToRemove.forEach(({ node, ...relToRemove }) => {
      const key = getRelationKey(relToRemove);
      let index = remaining.findIndex(rel => rel[RELATION_SOURCE] === node);

      if (index < 0) {
        index = remaining.findIndex(rel => !rel[RELATION_SOURCE] && getRelationKey(rel) === key);
      }

      if (index >= 0) {
        remaining.splice(index, 1);
      }
    });

    return remaining;
  };

  const composeRelations = ({
    lines,
    masterId,
    masterType,
    detailType,
    masterWrapperId,
    detailWrapperId,
    reactTo,
    order,
  }) => lines.map((item, index) => {
    let rel = {
      masterProfileId: masterId,
      masterWrapperId,
      masterProfileType: isSnakeCase(masterType) ? masterType : snakeCase(masterType).slice(0, -1).toLocaleUpperCase(),
      detailProfileId: item.content.id,
      detailWrapperId,
      detailProfileType: isSnakeCase(detailType) ? detailType : snakeCase(detailType).slice(0, -1).toLocaleUpperCase(),
      order: item.order || order + index,
    };

    if (masterId === PROFILE_TYPES.MATCH_PROFILE) {
      rel = {
        ...rel,
        jobProfileId: parentId,
      };
    }

    return reactTo ? {
      ...rel,
      reactTo,
    } : rel;
  });

  const link = ({
    initialData: profilesInSection,
    setInitialData: setSectionData,
    lines,
    masterId,
    masterWrapperId,
    masterType,
    detailType: addedProfileType,
    reactTo,
    localDataKey,
  }) => {
    // get order for newly added lines
    const order = profilesInSection.length ? (last(profilesInSection).order + 1) : 0;

    // filter match profiles so linked profile is not the same as parent profile
    const linesToAdd = lines.filter(line => line.content.id !== masterId);

    const massagedAddedProfiles = massageAddedProfiles(linesToAdd, addedProfileType, order, reactTo);

    if (linesToAdd && linesToAdd.length) {
      const newRelations = composeRelations({
        lines: linesToAdd,
        masterId,
        masterType,
        detailType: addedProfileType,
        masterWrapperId,
        detailWrapperId: null,
        reactTo,
        order,
      }).map((rel, i) => ({
        ...rel,
        [RELATION_SOURCE]: massagedAddedProfiles[i],
      }));
      const relsToAdd = [...addedRelations, ...newRelations];

      // set added relations to form field
      onLink(relsToAdd);

      // set added relations to component state
      setAddedRelations(relsToAdd);
    }

    const sectionData = [...profilesInSection, ...massagedAddedProfiles];
    const sectionDataForStorage = set({}, localDataKey, sectionData);

    dispatch(setCurrentProfileTreeContent(sectionDataForStorage));
    dispatch(setProfileTreeContent([...profileTreeContent, ...massagedAddedProfiles]));
    setSectionData(sectionData);
  };

  const unlink = ({
    parentData: sectionData,
    setParentData,
    line,
    masterId,
    masterWrapperId,
    masterType,
    detailType,
    detailWrapperId,
    reactTo,
    localDataKey,
  }) => {
    const subtreeRelations = getSubtreeRelations(line, masterId, reactTo);
    const relsToAdd = removeRelations(addedRelations, subtreeRelations);

    if (relsToAdd.length !== addedRelations.length) {
      onLink(relsToAdd);
      setAddedRelations(relsToAdd);
    }

    // find unlinking profile index in section
    const lineIndex = sectionData.indexOf(line);
    const index = lineIndex >= 0 ? lineIndex : sectionData.findIndex(item => item.content.id === line.content.id);

    // check whether the unlinking profile was added during editing
    const indexOfUnlinkedProfileInAddedProfiles = findRelIndex(addedRelations, masterId, line, reactTo);

    const isUnlinkingInitialData = indexOfUnlinkedProfileInAddedProfiles < 0;

    if (isUnlinkingInitialData) {
      const relsToDel = [...deletedRelations, ...composeRelations({
        lines: [line],
        masterId,
        masterType,
        detailType,
        masterWrapperId,
        detailWrapperId,
        reactTo,
      })];

      // set deleted relations to form field
      onUnlink(relsToDel);

      // set unlinked relations to component state
      setDeletedRelations(relsToDel);
    } else {
      // set added relations to form field
      onLink(relsToAdd);

      // set added relations to component state
      setAddedRelations(relsToAdd);
    }

    const newSectionData = [...sectionData];

    newSectionData.splice(index, 1);

    setParentData(newSectionData);

    const subtreeProfiles = new Set();
    const collectSubtreeProfiles = item => {
      subtreeProfiles.add(item);
      (item.childSnapshotWrappers || []).forEach(collectSubtreeProfiles);
    };
    collectSubtreeProfiles(line);

    const sectionDataForStorage = set({}, localDataKey, newSectionData);

    dispatch(setCurrentProfileTreeContent(sectionDataForStorage));
    dispatch(setProfileTreeContent(profileTreeContent.filter(item => !subtreeProfiles.has(item))));
  };

  return (
    <div>
      <div className={classNames(css['profile-tree'], className)}>
        <div className={css['profile-tree-container']}>
          {contentData && contentData.length ? (
            contentData.map((item, i) => (
              <ProfileBranch
                key={`profile-branch-${item.content.id}-${i}`}
                index={i}
                reactTo={PROFILE_RELATION_TYPES.NONE}
                linkingRules={linkingRules}
                recordData={item}
                record={record}
                profileType={ENTITY_KEYS.JOB_PROFILES}
                parentRecordData={parentRecordData}
                parentSectionKey={dataKey}
                parentSectionData={contentData}
                setParentSectionData={setData}
                rootId={parentRecordData.id}
                onLink={link}
                onUnlink={unlink}
                onDelete={unlink}
                okapi={okapi}
                showLabelsAsHotLink={showLabelsAsHotLink}
                resources={resources}
              />
            ))
          ) : (
            <div>
              <FormattedMessage
                id="ui-data-import.emptyMessage"
                values={{ type: <FormattedMessage id="ui-data-import.list" /> }}
              />
            </div>
          )}
        </div>
        {!isLinkerHidden && (
          <ProfileLinker
            id="linker-root"
            parentId={parentId}
            masterWrapperId={profileWrapperId}
            rootId={parentRecordData.id}
            parentType={ENTITY_KEYS.JOB_PROFILES}
            profileType={ENTITY_KEYS.JOB_PROFILES}
            linkingRules={linkingRules}
            dataKey={dataKey}
            initialData={contentData}
            setInitialData={setData}
            onLink={link}
            okapi={okapi}
            {...dataAttributes}
          />
        )}
      </div>
    </div>
  );
});

ProfileTree.propTypes = {
  linkingRules: PropTypes.object.isRequired,
  contentData: PropTypes.arrayOf(PropTypes.object).isRequired,
  okapi: okapiShape.isRequired,
  resources: PropTypes.object.isRequired,
  parentId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  profileWrapperId: PropTypes.string,
  relationsToAdd: PropTypes.arrayOf(PropTypes.object),
  relationsToDelete: PropTypes.arrayOf(PropTypes.object),
  onLink: PropTypes.func,
  onUnlink: PropTypes.func,
  setData: PropTypes.func,
  record: PropTypes.object,
  className: PropTypes.string,
  dataAttributes: PropTypes.object,
  showLabelsAsHotLink: PropTypes.bool,
};
